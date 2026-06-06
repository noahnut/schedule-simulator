package autoscaler

import (
	"fmt"
	"schedule-simulator/model"
	"schedule-simulator/scheduler"
	"schedule-simulator/store"
	"time"
)

const groupLabel = "node.kubernetes.io/nodegroup"

// Run loops every 3 seconds and applies scale-up / scale-down actions.
func Run(st *store.Store, sched *scheduler.Scheduler) {
	for range time.Tick(3 * time.Second) {
		Tick(st, sched)
	}
}

// Tick runs one autoscaler cycle synchronously. Exported so tests can call it directly.
func Tick(st *store.Store, sched *scheduler.Scheduler) {
	cfg := st.GetAutoscalerConfig()
	if cfg.Mode == model.AutoscalerOff {
		return
	}

	nodes := st.ReadyNodes()

	switch cfg.Mode {
	case model.AutoscalerCA:
		failed := st.FailedPods()
		if len(failed) > 0 {
			scaleUpCA(st, sched, failed, cfg, nodes)
		}
		ensureMinNodes(st, sched, cfg, nodes)

	case model.AutoscalerKarp:
		failed := st.FailedPods()
		if len(failed) > 0 {
			scaleUpKarpenter(st, sched, failed, cfg)
		}
	}

	if cfg.ScaleDown {
		scaleDown(st, cfg)
	}
}

// ── Cluster Autoscaler ────────────────────────────────────────────────────────

// scaleUpCA picks the smallest node group that fits the largest failing pod
// and has not yet reached maxNodes, then provisions one node.
func scaleUpCA(st *store.Store, sched *scheduler.Scheduler, failed []*model.Pod, cfg model.AutoscalerConfig, nodes []*model.Node) {
	if len(cfg.NodeGroups) == 0 {
		return
	}
	maxCPU, maxMem := maxRequests(failed)

	// Smallest group that fits the largest pod and is below its maxNodes cap.
	var chosen *model.NodeGroup
	for i := range cfg.NodeGroups {
		ng := &cfg.NodeGroups[i]
		if ng.MaxNodes > 0 && countInGroup(nodes, ng.Name) >= ng.MaxNodes {
			continue // at cap
		}
		if ng.CPU >= maxCPU && ng.Memory >= maxMem {
			if chosen == nil || ng.CPU < chosen.CPU {
				chosen = ng
			}
		}
	}
	// Nothing fits — pick the biggest group that is still below cap.
	if chosen == nil {
		for i := range cfg.NodeGroups {
			ng := &cfg.NodeGroups[i]
			if ng.MaxNodes > 0 && countInGroup(nodes, ng.Name) >= ng.MaxNodes {
				continue
			}
			if chosen == nil || ng.CPU > chosen.CPU {
				chosen = ng
			}
		}
	}
	if chosen == nil {
		return
	}
	provisionForGroup(st, sched, chosen)
}

// ensureMinNodes provisions nodes for any group below its minNodes floor.
func ensureMinNodes(st *store.Store, sched *scheduler.Scheduler, cfg model.AutoscalerConfig, nodes []*model.Node) {
	for i := range cfg.NodeGroups {
		ng := &cfg.NodeGroups[i]
		if ng.MinNodes <= 0 {
			continue
		}
		if countInGroup(nodes, ng.Name) < ng.MinNodes {
			provisionForGroup(st, sched, ng)
			return // one provision per tick
		}
	}
}

func provisionForGroup(st *store.Store, sched *scheduler.Scheduler, ng *model.NodeGroup) {
	name := fmt.Sprintf("cas-%05d", time.Now().UnixNano()%100000)
	labels := copyLabels(ng.Labels)
	labels["node.kubernetes.io/provisioner"] = "cluster-autoscaler"
	labels[groupLabel] = ng.Name
	provision(st, sched, name, ng.CPU, ng.Memory, labels, ng.Taints)
}

// countInGroup returns how many ready nodes belong to the named group.
func countInGroup(nodes []*model.Node, groupName string) int {
	n := 0
	for _, node := range nodes {
		if node.Labels[groupLabel] == groupName {
			n++
		}
	}
	return n
}

// ── Karpenter ─────────────────────────────────────────────────────────────────

func scaleUpKarpenter(st *store.Store, sched *scheduler.Scheduler, failed []*model.Pod, cfg model.AutoscalerConfig) {
	if len(cfg.InstanceTypes) == 0 {
		return
	}
	maxCPU, maxMem := maxRequests(failed)
	totalCPU, totalMem := sumRequests(failed)

	neededCPU := max(totalCPU+totalCPU/10, maxCPU)
	neededMem := max(totalMem+totalMem/10, maxMem)

	var chosen *model.InstanceType
	for i := range cfg.InstanceTypes {
		it := &cfg.InstanceTypes[i]
		if it.CPU >= neededCPU && it.Memory >= neededMem {
			if chosen == nil || it.CPU < chosen.CPU {
				chosen = it
			}
		}
	}
	if chosen == nil {
		for i := range cfg.InstanceTypes {
			it := &cfg.InstanceTypes[i]
			if it.CPU >= maxCPU && it.Memory >= maxMem {
				if chosen == nil || it.CPU > chosen.CPU {
					chosen = it
				}
			}
		}
	}
	if chosen == nil {
		return
	}
	name := fmt.Sprintf("karp-%05d", time.Now().UnixNano()%100000)
	labels := model.Labels{
		"node.kubernetes.io/provisioner":   "karpenter",
		"node.kubernetes.io/instance-type": chosen.Name,
	}
	provision(st, sched, name, chosen.CPU, chosen.Memory, labels, nil)
}

// ── Scale down ────────────────────────────────────────────────────────────────

// scaleDown removes one empty node per tick. For CA groups, it respects minNodes.
func scaleDown(st *store.Store, cfg model.AutoscalerConfig) {
	nodes := st.ReadyNodes()
	for _, n := range nodes {
		if len(n.PodIDs) > 0 {
			continue
		}
		// If this node belongs to a CA group, check minNodes.
		if groupName, ok := n.Labels[groupLabel]; ok {
			for i := range cfg.NodeGroups {
				ng := &cfg.NodeGroups[i]
				if ng.Name == groupName && ng.MinNodes > 0 {
					if countInGroup(nodes, groupName) <= ng.MinNodes {
						goto next // would go below minNodes — skip
					}
				}
			}
		}
		st.RemoveNode(n.ID)
		return
	next:
	}
}

// ── helpers ───────────────────────────────────────────────────────────────────

func provision(st *store.Store, sched *scheduler.Scheduler, name string, cpu, memory int, labels model.Labels, taints []model.Taint) {
	if err := st.AddNode(&model.Node{
		ID:       name,
		Labels:   labels,
		Taints:   taints,
		Capacity: model.ResourceList{CPU: cpu, Memory: memory},
	}); err != nil {
		return
	}
	nodes := st.ReadyNodes()
	allPods := st.AllPods()
	for _, pod := range st.FailedPods() {
		trace := sched.Schedule(pod, nodes, allPods)
		st.ApplyScheduleResult(pod, trace)
		allPods = st.AllPods()
	}
}

func maxRequests(pods []*model.Pod) (cpu, mem int) {
	for _, p := range pods {
		if p.Resources.Requests.CPU > cpu {
			cpu = p.Resources.Requests.CPU
		}
		if p.Resources.Requests.Memory > mem {
			mem = p.Resources.Requests.Memory
		}
	}
	return
}

func sumRequests(pods []*model.Pod) (cpu, mem int) {
	for _, p := range pods {
		cpu += p.Resources.Requests.CPU
		mem += p.Resources.Requests.Memory
	}
	return
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func copyLabels(src model.Labels) model.Labels {
	out := make(model.Labels, len(src)+2)
	for k, v := range src {
		out[k] = v
	}
	return out
}
