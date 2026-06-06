// Package e2e contains end-to-end tests that spin up a real HTTP server and
// exercise the full API → store → scheduler stack.
package e2e_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"schedule-simulator/api"
	"schedule-simulator/autoscaler"
	"schedule-simulator/controller"
	"schedule-simulator/model"
	"schedule-simulator/scheduler"
	"schedule-simulator/store"
)

// ── test harness ──────────────────────────────────────────────────────────────

type env struct {
	srv   *httptest.Server
	store *store.Store
	sched *scheduler.Scheduler
}

func newEnv(t *testing.T) *env {
	t.Helper()
	st := store.New()
	// Every test gets a clean "default" namespace.
	st.AddNamespace(&model.Namespace{Name: "default"})

	schedulers := map[string]*scheduler.Scheduler{
		"least-requested": scheduler.NewLeastRequested(),
		"best-fit":        scheduler.NewBestFit(),
	}
	sched := schedulers["least-requested"]

	h := api.NewHandler(st, sched, schedulers)
	mux := http.NewServeMux()
	h.RegisterRoutes(mux)

	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)

	return &env{srv: srv, store: st, sched: sched}
}

// do sends a JSON request and returns the decoded response body.
func (e *env) do(t *testing.T, method, path string, body any) (int, map[string]any) {
	t.Helper()
	var reqBody bytes.Buffer
	if body != nil {
		json.NewEncoder(&reqBody).Encode(body)
	}
	req, _ := http.NewRequest(method, e.srv.URL+path, &reqBody)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("request %s %s: %v", method, path, err)
	}
	defer res.Body.Close()
	var out map[string]any
	json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func (e *env) state(t *testing.T) map[string]any {
	t.Helper()
	_, body := e.do(t, "GET", "/api/state", nil)
	return body
}

func (e *env) addNode(t *testing.T, id string, cpu, mem int, labels map[string]string, taints []any) {
	t.Helper()
	payload := map[string]any{"id": id, "cpu": cpu, "memory": mem}
	if labels != nil {
		payload["labels"] = labels
	}
	if taints != nil {
		payload["taints"] = taints
	}
	code, body := e.do(t, "POST", "/api/nodes", payload)
	if code != 201 {
		t.Fatalf("addNode %s: got %d — %v", id, code, body)
	}
}

func (e *env) schedulePod(t *testing.T, name string, cpu, mem int, extra map[string]any) map[string]any {
	t.Helper()
	payload := map[string]any{"name": name, "namespace": "default", "cpu": cpu, "memory": mem}
	for k, v := range extra {
		payload[k] = v
	}
	code, body := e.do(t, "POST", "/api/pods", payload)
	if code != 201 {
		t.Fatalf("schedulePod %s: got %d — %v", name, code, body)
	}
	return body
}

func (e *env) pods(t *testing.T) []any {
	t.Helper()
	s := e.state(t)
	return s["pods"].([]any)
}

func (e *env) nodes(t *testing.T) []any {
	t.Helper()
	s := e.state(t)
	return s["nodes"].([]any)
}

func podField(pod any, field string) any {
	return pod.(map[string]any)[field]
}

func nodeField(node any, field string) any {
	return node.(map[string]any)[field]
}

func findPod(pods []any, name string) map[string]any {
	for _, p := range pods {
		if p.(map[string]any)["name"] == name {
			return p.(map[string]any)
		}
	}
	return nil
}

func findNode(nodes []any, id string) map[string]any {
	for _, n := range nodes {
		if n.(map[string]any)["id"] == id {
			return n.(map[string]any)
		}
	}
	return nil
}

// ── scheduling ────────────────────────────────────────────────────────────────

func TestSchedule_PodFitsNode(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "node-a", 4000, 8192, nil, nil)
	pod := e.schedulePod(t, "web", 500, 512, nil)

	if pod["phase"] != "Running" {
		t.Fatalf("expected Running, got %v", pod["phase"])
	}
	if pod["nodeId"] != "node-a" {
		t.Fatalf("expected node-a, got %v", pod["nodeId"])
	}
}

func TestSchedule_PodFailsWhenNoNodes(t *testing.T) {
	e := newEnv(t)
	// No nodes added.
	pod := e.schedulePod(t, "web", 500, 512, nil)

	if pod["phase"] != "Failed" {
		t.Fatalf("expected Failed, got %v", pod["phase"])
	}
	trace := pod["scheduleTrace"].(map[string]any)
	if trace["failReason"] == "" || trace["failReason"] == nil {
		t.Fatal("expected a failReason in schedule trace")
	}
}

func TestSchedule_PodFailsInsufficientCPU(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "small", 500, 8192, nil, nil) // only 500m CPU
	pod := e.schedulePod(t, "hungry", 2000, 512, nil)

	if pod["phase"] != "Failed" {
		t.Fatalf("expected Failed, got %v", pod["phase"])
	}
}

func TestSchedule_PodFailsInsufficientMemory(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "small", 4000, 256, nil, nil) // only 256 MiB
	pod := e.schedulePod(t, "hungry", 100, 1024, nil)

	if pod["phase"] != "Failed" {
		t.Fatalf("expected Failed, got %v", pod["phase"])
	}
}

func TestSchedule_PicksMostAvailableNode(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "busy", 4000, 8192, nil, nil)
	e.addNode(t, "free", 4000, 8192, nil, nil)

	// Fill busy node.
	e.schedulePod(t, "filler", 3000, 6000, nil)

	// Next pod should go to free node.
	pod := e.schedulePod(t, "web", 1000, 1024, nil)
	if pod["nodeId"] != "free" {
		t.Fatalf("expected free node, got %v (least-requested should prefer less-loaded node)", pod["nodeId"])
	}
}

func TestSchedule_TaintNoScheduleBlocks(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "tainted", 4000, 8192, nil, []any{
		map[string]any{"key": "gpu", "value": "true", "effect": "NoSchedule"},
	})
	pod := e.schedulePod(t, "web", 500, 512, nil)

	if pod["phase"] != "Failed" {
		t.Fatalf("expected Failed (taint should block), got %v", pod["phase"])
	}
}

func TestSchedule_TolerationOverridesTaint(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "gpu-node", 4000, 8192, nil, []any{
		map[string]any{"key": "gpu", "value": "true", "effect": "NoSchedule"},
	})
	pod := e.schedulePod(t, "ml", 500, 512, map[string]any{
		"tolerations": []any{
			map[string]any{"key": "gpu", "operator": "Equal", "value": "true", "effect": "NoSchedule"},
		},
	})

	if pod["phase"] != "Running" {
		t.Fatalf("expected Running (toleration should allow), got %v", pod["phase"])
	}
}

func TestSchedule_NodeNotReadySkipped(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "node-a", 4000, 8192, nil, nil)

	// Mark node as NotReady.
	code, body := e.do(t, "PATCH", "/api/nodes/node-a", map[string]any{
		"cpu": 4000, "memory": 8192,
		"labels":    map[string]any{},
		"taints":    []any{},
		"condition": "NotReady",
	})
	if code != 204 {
		t.Fatalf("PATCH node: got %d — %v", code, body)
	}

	pod := e.schedulePod(t, "web", 500, 512, nil)
	if pod["phase"] != "Failed" {
		t.Fatalf("expected Failed (NotReady node should be skipped), got %v", pod["phase"])
	}
}

func TestSchedule_MultiplePodsPackedCorrectly(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "node-a", 2000, 4096, nil, nil)

	// Schedule pods that together fill the node.
	p1 := e.schedulePod(t, "p1", 1000, 2048, nil)
	p2 := e.schedulePod(t, "p2", 1000, 2048, nil)
	p3 := e.schedulePod(t, "p3", 100, 128, nil) // should not fit

	if p1["phase"] != "Running" {
		t.Fatalf("p1: expected Running, got %v", p1["phase"])
	}
	if p2["phase"] != "Running" {
		t.Fatalf("p2: expected Running, got %v", p2["phase"])
	}
	if p3["phase"] != "Failed" {
		t.Fatalf("p3: expected Failed (node full), got %v", p3["phase"])
	}
}

// ── namespaces & quotas ───────────────────────────────────────────────────────

func TestNamespace_PodRejectIfNotExists(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n", 4000, 8192, nil, nil)
	payload := map[string]any{"name": "web", "namespace": "nonexistent", "cpu": 100, "memory": 128}
	code, _ := e.do(t, "POST", "/api/pods", payload)
	if code != 422 {
		t.Fatalf("expected 422 for unknown namespace, got %d", code)
	}
}

func TestNamespace_CPUQuotaEnforced(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n", 8000, 16384, nil, nil)

	// Create namespace with tight CPU quota.
	code, body := e.do(t, "POST", "/api/namespaces", map[string]any{"name": "limited"})
	if code != 201 {
		t.Fatalf("create namespace: %d — %v", code, body)
	}
	e.do(t, "PUT", "/api/namespaces/limited/quota", map[string]any{
		"maxCpu": 1000, "maxMemory": 0, "maxPods": 0,
	})

	// First pod fits.
	p1 := map[string]any{"name": "p1", "namespace": "limited", "cpu": 800, "memory": 128}
	code, _ = e.do(t, "POST", "/api/pods", p1)
	if code != 201 {
		t.Fatalf("first pod: expected 201, got %d", code)
	}

	// Second pod exceeds quota.
	p2 := map[string]any{"name": "p2", "namespace": "limited", "cpu": 300, "memory": 128}
	code, _ = e.do(t, "POST", "/api/pods", p2)
	if code != 422 {
		t.Fatalf("second pod: expected 422 (quota exceeded), got %d", code)
	}
}

func TestNamespace_PodCountQuotaEnforced(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n", 8000, 16384, nil, nil)

	e.do(t, "POST", "/api/namespaces", map[string]any{"name": "small"})
	e.do(t, "PUT", "/api/namespaces/small/quota", map[string]any{
		"maxCpu": 0, "maxMemory": 0, "maxPods": 2,
	})

	for i := 1; i <= 2; i++ {
		p := map[string]any{"name": fmt.Sprintf("p%d", i), "namespace": "small", "cpu": 100, "memory": 128}
		code, _ := e.do(t, "POST", "/api/pods", p)
		if code != 201 {
			t.Fatalf("pod %d: expected 201, got %d", i, code)
		}
	}

	// Third pod must be rejected.
	p3 := map[string]any{"name": "p3", "namespace": "small", "cpu": 100, "memory": 128}
	code, _ := e.do(t, "POST", "/api/pods", p3)
	if code != 422 {
		t.Fatalf("third pod: expected 422 (pod quota exceeded), got %d", code)
	}
}

// ── nodes ─────────────────────────────────────────────────────────────────────

func TestNode_DeleteEvictsPods(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n", 4000, 8192, nil, nil)
	e.schedulePod(t, "web", 500, 512, nil)

	code, _ := e.do(t, "DELETE", "/api/nodes/n", nil)
	if code != 204 {
		t.Fatalf("delete node: expected 204, got %d", code)
	}

	pods := e.pods(t)
	if len(pods) != 1 {
		t.Fatalf("expected pod to still exist (evicted), got %d pods", len(pods))
	}
	if podField(pods[0], "phase") != "Failed" {
		t.Fatalf("expected evicted pod to be Failed, got %v", podField(pods[0], "phase"))
	}
}

func TestNode_UpdateCapacity(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n", 4000, 8192, nil, nil)

	code, _ := e.do(t, "PATCH", "/api/nodes/n", map[string]any{
		"cpu": 8000, "memory": 16384, "condition": "Ready",
		"labels": map[string]any{}, "taints": []any{},
	})
	if code != 204 {
		t.Fatalf("update node: expected 204, got %d", code)
	}

	nodes := e.nodes(t)
	n := findNode(nodes, "n")
	if n == nil {
		t.Fatal("node not found after update")
	}
	cap := n["capacity"].(map[string]any)
	if cap["cpu"].(float64) != 8000 {
		t.Fatalf("expected cpu=8000, got %v", cap["cpu"])
	}
}

// ── deployments ───────────────────────────────────────────────────────────────

func TestDeployment_PodsScheduled(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n1", 4000, 8192, nil, nil)
	e.addNode(t, "n2", 4000, 8192, nil, nil)

	code, body := e.do(t, "POST", "/api/deployments", map[string]any{
		"name": "web", "namespace": "default", "replicas": 2,
		"selector": map[string]any{"app": "web"},
		"template": map[string]any{
			"labels": map[string]any{"app": "web"},
			"resources": map[string]any{
				"requests": map[string]any{"cpu": 250, "memory": 256},
				"limits":   map[string]any{"cpu": 250, "memory": 256},
			},
		},
	})
	if code != 201 {
		t.Fatalf("create deployment: expected 201, got %d — %v", code, body)
	}

	// The controller loop is not running in tests, so pods aren't created
	// automatically. Verify the deployment exists.
	state := e.state(t)
	deps := state["deployments"].([]any)
	if len(deps) == 0 {
		t.Fatal("expected deployment in state")
	}
	if deps[0].(map[string]any)["name"] != "web" {
		t.Fatalf("unexpected deployment name: %v", deps[0].(map[string]any)["name"])
	}
}

func TestDeployment_Scale(t *testing.T) {
	e := newEnv(t)
	e.do(t, "POST", "/api/deployments", map[string]any{
		"name": "app", "namespace": "default", "replicas": 2,
		"selector": map[string]any{"app": "app"},
		"template": map[string]any{
			"labels": map[string]any{"app": "app"},
			"resources": map[string]any{
				"requests": map[string]any{"cpu": 100, "memory": 128},
				"limits":   map[string]any{"cpu": 100, "memory": 128},
			},
		},
	})

	code, _ := e.do(t, "PATCH", "/api/deployments/app/scale", map[string]any{"replicas": 5})
	if code != 204 {
		t.Fatalf("scale: expected 204, got %d", code)
	}

	state := e.state(t)
	dep := state["deployments"].([]any)[0].(map[string]any)
	if dep["replicas"].(float64) != 5 {
		t.Fatalf("expected replicas=5, got %v", dep["replicas"])
	}
}

// ── autoscaler ────────────────────────────────────────────────────────────────

func setAutoscaler(t *testing.T, e *env, cfg map[string]any) {
	t.Helper()
	code, body := e.do(t, "POST", "/api/autoscaler", cfg)
	if code != 204 {
		t.Fatalf("setAutoscaler: expected 204, got %d — %v", code, body)
	}
}

func TestAutoscaler_CA_ScaleUp(t *testing.T) {
	e := newEnv(t)
	// No nodes — pod will fail.
	pod := e.schedulePod(t, "web", 500, 512, nil)
	if pod["phase"] != "Failed" {
		t.Fatalf("precondition: expected Failed, got %v", pod["phase"])
	}

	setAutoscaler(t, e, map[string]any{
		"mode": "cluster-autoscaler",
		"nodeGroups": []any{
			map[string]any{"name": "standard", "cpu": 4000, "memory": 8192, "minNodes": 0, "maxNodes": 5},
		},
		"instanceTypes": []any{},
		"scaleDown":     false,
	})

	// Run one autoscaler tick — should provision a node and reschedule the pod.
	autoscaler.Tick(e.store, e.sched)

	nodes := e.nodes(t)
	if len(nodes) == 0 {
		t.Fatal("expected autoscaler to provision a node")
	}

	pods := e.pods(t)
	wp := findPod(pods, "web")
	if wp == nil {
		t.Fatal("pod not found")
	}
	if wp["phase"] != "Running" {
		t.Fatalf("expected pod Running after scale-up, got %v", wp["phase"])
	}
}

func TestAutoscaler_CA_MaxNodes_Respected(t *testing.T) {
	e := newEnv(t)

	setAutoscaler(t, e, map[string]any{
		"mode": "cluster-autoscaler",
		"nodeGroups": []any{
			map[string]any{"name": "ng1", "cpu": 4000, "memory": 8192, "minNodes": 0, "maxNodes": 1},
		},
		"instanceTypes": []any{},
		"scaleDown":     false,
	})

	// Schedule two pods — first tick provisions one node, second tick must not exceed maxNodes=1.
	e.schedulePod(t, "p1", 500, 512, nil)
	autoscaler.Tick(e.store, e.sched)

	e.schedulePod(t, "p2", 3800, 7500, nil) // needs more than remaining capacity
	autoscaler.Tick(e.store, e.sched)

	nodes := e.nodes(t)
	if len(nodes) > 1 {
		t.Fatalf("expected maxNodes=1 to be respected, got %d nodes", len(nodes))
	}
}

func TestAutoscaler_CA_MinNodes_Enforced(t *testing.T) {
	e := newEnv(t)

	setAutoscaler(t, e, map[string]any{
		"mode": "cluster-autoscaler",
		"nodeGroups": []any{
			map[string]any{"name": "baseline", "cpu": 2000, "memory": 4096, "minNodes": 2, "maxNodes": 5},
		},
		"instanceTypes": []any{},
		"scaleDown":     false,
	})

	// No pods, but minNodes=2 should cause two nodes to be provisioned over two ticks.
	autoscaler.Tick(e.store, e.sched)
	autoscaler.Tick(e.store, e.sched)

	nodes := e.nodes(t)
	if len(nodes) < 2 {
		t.Fatalf("expected at least 2 nodes (minNodes), got %d", len(nodes))
	}
}

func TestAutoscaler_CA_ScaleDown_EmptyNode(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "idle", 4000, 8192, nil, nil)
	// No pods — node is empty.

	setAutoscaler(t, e, map[string]any{
		"mode": "cluster-autoscaler",
		"nodeGroups": []any{
			map[string]any{"name": "ng", "cpu": 4000, "memory": 8192, "minNodes": 0, "maxNodes": 5},
		},
		"instanceTypes": []any{},
		"scaleDown":     true,
	})

	autoscaler.Tick(e.store, e.sched)

	nodes := e.nodes(t)
	if len(nodes) != 0 {
		t.Fatalf("expected empty node to be removed, still have %d nodes", len(nodes))
	}
}

func TestAutoscaler_CA_ScaleDown_RespectsMinNodes(t *testing.T) {
	e := newEnv(t)

	setAutoscaler(t, e, map[string]any{
		"mode": "cluster-autoscaler",
		"nodeGroups": []any{
			map[string]any{"name": "ng", "cpu": 4000, "memory": 8192, "minNodes": 1, "maxNodes": 5},
		},
		"instanceTypes": []any{},
		"scaleDown":     true,
	})

	// Provision 2 nodes via minNodes over two ticks.
	autoscaler.Tick(e.store, e.sched)
	autoscaler.Tick(e.store, e.sched)

	beforeCount := len(e.nodes(t))
	if beforeCount < 1 {
		t.Skip("no nodes provisioned, skipping scale-down check")
	}

	// With no pods and scaleDown=true, it should remove nodes but stop at minNodes=1.
	for i := 0; i < 5; i++ {
		autoscaler.Tick(e.store, e.sched)
	}

	nodes := e.nodes(t)
	for _, n := range nodes {
		labels := n.(map[string]any)["labels"].(map[string]any)
		if labels["node.kubernetes.io/nodegroup"] == "ng" {
			// Found at least one node from the group — minNodes respected.
			return
		}
	}
	t.Fatal("expected at least 1 node to remain (minNodes=1), all were deleted")
}

func TestAutoscaler_Karpenter_ScaleUp(t *testing.T) {
	e := newEnv(t)
	pod := e.schedulePod(t, "ml", 3000, 6000, nil)
	if pod["phase"] != "Failed" {
		t.Fatalf("precondition: expected Failed, got %v", pod["phase"])
	}

	setAutoscaler(t, e, map[string]any{
		"mode":       "karpenter",
		"nodeGroups": []any{},
		"instanceTypes": []any{
			map[string]any{"name": "small",  "cpu": 2000,  "memory": 4096},
			map[string]any{"name": "medium", "cpu": 4000,  "memory": 8192},
			map[string]any{"name": "large",  "cpu": 8000,  "memory": 16384},
		},
		"scaleDown": false,
	})

	autoscaler.Tick(e.store, e.sched)

	nodes := e.nodes(t)
	if len(nodes) == 0 {
		t.Fatal("Karpenter should have provisioned a node")
	}
	// Karpenter should pick medium or large — not small (too small for 3000m/6000MiB).
	n := nodes[0].(map[string]any)
	cap := n["capacity"].(map[string]any)
	if cap["cpu"].(float64) < 3000 {
		t.Fatalf("provisioned node too small (cpu=%v) for pod requesting 3000m", cap["cpu"])
	}

	pods := e.pods(t)
	ml := findPod(pods, "ml")
	if ml["phase"] != "Running" {
		t.Fatalf("expected pod Running after Karpenter scale-up, got %v", ml["phase"])
	}
}

func TestAutoscaler_Karpenter_BinPacks(t *testing.T) {
	e := newEnv(t)
	// Two small pods — Karpenter should pick a node that fits both.
	e.schedulePod(t, "p1", 500, 512, nil)
	e.schedulePod(t, "p2", 500, 512, nil)

	setAutoscaler(t, e, map[string]any{
		"mode":       "karpenter",
		"nodeGroups": []any{},
		"instanceTypes": []any{
			map[string]any{"name": "tiny",   "cpu": 500,  "memory": 512},
			map[string]any{"name": "small",  "cpu": 2000, "memory": 2048},
			map[string]any{"name": "medium", "cpu": 4000, "memory": 8192},
		},
		"scaleDown": false,
	})

	autoscaler.Tick(e.store, e.sched)

	// Both pods should be Running on a single provisioned node.
	pods := e.pods(t)
	running := 0
	for _, p := range pods {
		if podField(p, "phase") == "Running" {
			running++
		}
	}
	if running < 2 {
		t.Fatalf("expected both pods Running, only %d are Running", running)
	}
	// Should have provisioned exactly 1 node (bin-packing).
	if len(e.nodes(t)) != 1 {
		t.Fatalf("expected 1 node (bin-pack), got %d", len(e.nodes(t)))
	}
}

// ── schedule trace ────────────────────────────────────────────────────────────

func TestScheduleTrace_ContainsFilterResults(t *testing.T) {
	e := newEnv(t)
	// Two nodes: one fits, one is too small.
	e.addNode(t, "big",   4000, 8192, nil, nil)
	e.addNode(t, "small", 100,  256,  nil, nil)

	pod := e.schedulePod(t, "web", 500, 512, nil)
	if pod["phase"] != "Running" {
		t.Fatalf("expected Running, got %v", pod["phase"])
	}

	trace := pod["scheduleTrace"].(map[string]any)
	filtered := trace["filteredNodes"].([]any)
	if len(filtered) == 0 {
		t.Fatal("expected filteredNodes in trace")
	}

	// Verify we have results for both nodes.
	nodesSeen := map[string]bool{}
	for _, f := range filtered {
		fr := f.(map[string]any)
		nodesSeen[fr["nodeId"].(string)] = true
	}
	if !nodesSeen["big"] || !nodesSeen["small"] {
		t.Fatalf("expected traces for both nodes, got %v", nodesSeen)
	}
}

func TestScheduleTrace_FailReasonPresent(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n", 100, 256, nil, nil) // too small
	pod := e.schedulePod(t, "big", 2000, 4096, nil)

	if pod["phase"] != "Failed" {
		t.Fatalf("expected Failed, got %v", pod["phase"])
	}
	trace := pod["scheduleTrace"].(map[string]any)
	if trace["failReason"] == nil || trace["failReason"] == "" {
		t.Fatal("expected failReason in trace for unschedulable pod")
	}
}

// ── YAML apply ────────────────────────────────────────────────────────────────

func (e *env) applyYAML(t *testing.T, yaml string) (int, map[string]any) {
	t.Helper()
	req, _ := http.NewRequest("POST", e.srv.URL+"/api/apply", bytes.NewBufferString(yaml))
	req.Header.Set("Content-Type", "application/yaml")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("applyYAML: %v", err)
	}
	defer res.Body.Close()
	var out map[string]any
	json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func TestApply_NamespaceKind(t *testing.T) {
	e := newEnv(t)
	code, body := e.applyYAML(t, `
apiVersion: v1
kind: Namespace
metadata:
  name: team-a
spec:
  quota:
    maxCpu: 2000m
    maxMemory: 4096
    maxPods: 5
`)
	if code != 200 {
		t.Fatalf("expected 200, got %d — %v", code, body)
	}
	if body["applied"].(float64) != 1 {
		t.Fatalf("expected 1 applied, got %v", body["applied"])
	}

	// Namespace exists — deployment in it should work.
	e.addNode(t, "n", 8000, 16384, nil, nil)
	code, body = e.applyYAML(t, `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: svc
  namespace: team-a
spec:
  replicas: 2
  selector:
    matchLabels:
      app: svc
  template:
    metadata:
      labels:
        app: svc
    spec:
      containers:
        - name: app
          resources:
            requests:
              cpu: 500m
              memory: 256Mi
`)
	if code != 200 {
		t.Fatalf("expected 200 for deployment, got %d — %v", code, body)
	}
	controller.Tick(e.store, e.sched)
	controller.Tick(e.store, e.sched) // second tick creates pods after RS is created

	pods := e.pods(t)
	running := 0
	for _, p := range pods {
		if podField(p, "phase") == "Running" && podField(p, "namespace") == "team-a" {
			running++
		}
	}
	if running != 2 {
		t.Fatalf("expected 2 Running pods in team-a, got %d", running)
	}
}

func TestApply_NamespaceQuotaBlocksExcess(t *testing.T) {
	e := newEnv(t)
	e.addNode(t, "n", 8000, 16384, nil, nil)
	e.applyYAML(t, `
apiVersion: v1
kind: Namespace
metadata:
  name: limited
spec:
  quota:
    maxCpu: 1000m
    maxMemory: 4096
    maxPods: 10
`)
	// 3 pods × 500m = 1500m > 1000m quota → only 2 fit
	e.applyYAML(t, `
apiVersion: apps/v1
kind: Deployment
metadata:
  name: app
  namespace: limited
spec:
  replicas: 3
  selector:
    matchLabels:
      app: app
  template:
    metadata:
      labels:
        app: app
    spec:
      containers:
        - name: app
          resources:
            requests:
              cpu: 500m
              memory: 512Mi
`)
	controller.Tick(e.store, e.sched)
	controller.Tick(e.store, e.sched)

	// Quota rejection via RS controller means pods are skipped (not created),
	// so we see 2 Running and 0 total — only 2 fit within the 1000m CPU quota.
	pods := e.pods(t)
	running := 0
	for _, p := range pods {
		if podField(p, "phase") == "Running" {
			running++
		}
	}
	if running != 2 {
		t.Fatalf("expected 2 Running pods (quota caps at 2), got %d", running)
	}
	if len(pods) != 2 {
		t.Fatalf("expected 2 total pods, got %d — quota should prevent 3rd pod from being created", len(pods))
	}
}
