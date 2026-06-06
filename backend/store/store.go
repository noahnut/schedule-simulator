package store

import (
	"fmt"
	"math/rand"
	"schedule-simulator/model"
	"strconv"
	"strings"
	"sync"
	"time"
)

type ClusterState struct {
	Nodes            []*model.Node            `json:"nodes"`
	Pods             []*model.Pod             `json:"pods"`
	ReplicaSets      []*model.ReplicaSet      `json:"replicaSets"`
	Deployments      []*model.Deployment      `json:"deployments"`
	Namespaces       []*model.Namespace       `json:"namespaces"`
	Events           []model.Event            `json:"events"`
	SchedulerMode    string                   `json:"schedulerMode"`
	AutoscalerConfig model.AutoscalerConfig   `json:"autoscalerConfig"`
}

type Store struct {
	mu               sync.RWMutex
	nodes            map[string]*model.Node
	pods             map[string]*model.Pod
	replicaSets      map[string]*model.ReplicaSet // key: ns/name
	deployments      map[string]*model.Deployment  // key: ns/name
	namespaces       map[string]*model.Namespace
	events           []model.Event
	nextID           int
	SchedulerMode    string
	autoscalerConfig model.AutoscalerConfig
}

func New() *Store {
	return &Store{
		nodes:         make(map[string]*model.Node),
		pods:          make(map[string]*model.Pod),
		replicaSets:   make(map[string]*model.ReplicaSet),
		deployments:   make(map[string]*model.Deployment),
		namespaces:    make(map[string]*model.Namespace),
		SchedulerMode: "least-requested",
	}
}

func (s *Store) genID() string {
	s.nextID++
	return fmt.Sprintf("%d", s.nextID)
}

func rsKey(ns, name string) string { return ns + "/" + name }


// ── Nodes ─────────────────────────────────────────────────────────────────────

func (s *Store) AddNode(n *model.Node) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.nodes[n.ID]; exists {
		return fmt.Errorf("node %q already exists", n.ID)
	}
	if n.Labels == nil {
		n.Labels = make(model.Labels)
	}
	n.Labels["kubernetes.io/hostname"] = n.ID
	n.Condition = model.NodeReady
	n.PodIDs = []string{}
	s.nodes[n.ID] = n
	s.log(model.LevelInfo, fmt.Sprintf("node/%s added (CPU:%dm Mem:%dMiB)", n.ID, n.Capacity.CPU, n.Capacity.Memory), "", "node/"+n.ID)
	return nil
}

func (s *Store) RemoveNode(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	n, ok := s.nodes[id]
	if !ok {
		return fmt.Errorf("node %q not found", id)
	}
	// Evict all pods on this node
	for _, pid := range n.PodIDs {
		if p, ok := s.pods[pid]; ok {
			p.Phase = model.PodFailed
			p.NodeID = ""
		}
	}
	delete(s.nodes, id)
	s.log(model.LevelWarn, fmt.Sprintf("node/%s removed, %d pods evicted", id, len(n.PodIDs)), "", "node/"+id)
	return nil
}

func (s *Store) UpdateNodeTaints(id string, taints []model.Taint) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	n, ok := s.nodes[id]
	if !ok {
		return fmt.Errorf("node %q not found", id)
	}
	n.Taints = taints
	s.log(model.LevelInfo, fmt.Sprintf("node/%s taints updated (%d taints)", id, len(taints)), "", "node/"+id)
	return nil
}

func (s *Store) UpdateNode(id string, cpu, memory int, labels model.Labels, taints []model.Taint, condition model.NodeCondition) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	n, ok := s.nodes[id]
	if !ok {
		return fmt.Errorf("node %q not found", id)
	}
	if cpu > 0 {
		n.Capacity.CPU = cpu
	}
	if memory > 0 {
		n.Capacity.Memory = memory
	}
	if labels != nil {
		labels["kubernetes.io/hostname"] = id
		n.Labels = labels
	}
	if taints != nil {
		n.Taints = taints
	}
	if condition != "" {
		n.Condition = condition
	}
	s.log(model.LevelInfo, fmt.Sprintf("node/%s updated", id), "", "node/"+id)
	return nil
}

// SyncNodePool ensures exactly count nodes named prefix-1 … prefix-N exist with the given capacity.
// Extra pool nodes (prefix-M where M > count) are removed; missing ones are created.
// Non-pool nodes (those whose name doesn't match the prefix-N pattern) are never touched.
func (s *Store) SyncNodePool(prefix string, capacity model.ResourceList, count int, labels model.Labels, taints []model.Taint) (added, removed int, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	// Remove pool nodes beyond the desired count.
	for id, n := range s.nodes {
		if !isPoolNode(id, prefix) {
			continue
		}
		idx := poolNodeIndex(id, prefix)
		if idx > count {
			for _, pid := range n.PodIDs {
				if p, ok := s.pods[pid]; ok {
					p.Phase = model.PodFailed
					p.NodeID = ""
				}
			}
			delete(s.nodes, id)
			s.log(model.LevelWarn, fmt.Sprintf("node/%s removed from pool, %d pods evicted", id, len(n.PodIDs)), "", "node/"+id)
			removed++
		}
	}

	// Add missing pool nodes 1..count.
	for i := 1; i <= count; i++ {
		id := fmt.Sprintf("%s-%d", prefix, i)
		if _, exists := s.nodes[id]; exists {
			continue
		}
		labelsCopy := make(model.Labels, len(labels)+1)
		for k, v := range labels {
			labelsCopy[k] = v
		}
		labelsCopy["kubernetes.io/hostname"] = id
		n := &model.Node{
			ID:        id,
			Labels:    labelsCopy,
			Taints:    taints,
			Capacity:  capacity,
			Condition: model.NodeReady,
			PodIDs:    []string{},
		}
		s.nodes[id] = n
		s.log(model.LevelInfo, fmt.Sprintf("node/%s added to pool (CPU:%dm Mem:%dMiB)", id, capacity.CPU, capacity.Memory), "", "node/"+id)
		added++
	}
	return added, removed, nil
}

func isPoolNode(id, prefix string) bool {
	if !strings.HasPrefix(id, prefix+"-") {
		return false
	}
	_, err := strconv.Atoi(strings.TrimPrefix(id, prefix+"-"))
	return err == nil
}

func poolNodeIndex(id, prefix string) int {
	n, _ := strconv.Atoi(strings.TrimPrefix(id, prefix+"-"))
	return n
}

func (s *Store) GetNode(id string) (*model.Node, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	n, ok := s.nodes[id]
	return n, ok
}

func (s *Store) ReadyNodes() []*model.Node {
	var out []*model.Node
	for _, n := range s.nodes {
		if n.Condition == model.NodeReady {
			out = append(out, n)
		}
	}
	return out
}

// ── Pods ──────────────────────────────────────────────────────────────────────

func (s *Store) AddPod(p *model.Pod) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.addPodLocked(p)
}

// addPodLocked adds a pod; caller must hold the write lock.
func (s *Store) addPodLocked(p *model.Pod) error {
	ns, ok := s.namespaces[p.Namespace]
	if !ok {
		return fmt.Errorf("namespace %q not found", p.Namespace)
	}
	if ns.Quota != nil {
		q := ns.Quota
		usage := s.quotaUsageLocked(p.Namespace)
		if q.MaxCPU > 0 && usage.UsedCPU+p.Resources.Requests.CPU > q.MaxCPU {
			return fmt.Errorf("quota exceeded: CPU %dm/%dm used in namespace %q", usage.UsedCPU+p.Resources.Requests.CPU, q.MaxCPU, p.Namespace)
		}
		if q.MaxMemory > 0 && usage.UsedMemory+p.Resources.Requests.Memory > q.MaxMemory {
			return fmt.Errorf("quota exceeded: Memory %dMiB/%dMiB used in namespace %q", usage.UsedMemory+p.Resources.Requests.Memory, q.MaxMemory, p.Namespace)
		}
		if q.MaxPods > 0 && usage.UsedPods+1 > q.MaxPods {
			return fmt.Errorf("quota exceeded: Pods %d/%d used in namespace %q", usage.UsedPods+1, q.MaxPods, p.Namespace)
		}
	}
	if p.ID == "" {
		p.ID = s.genID()
	}
	if p.Labels == nil {
		p.Labels = make(model.Labels)
	}
	p.Phase = model.PodPending
	p.CreatedAt = time.Now()
	p.Tolerations = nonNilTolerations(p.Tolerations)
	s.pods[p.ID] = p
	return nil
}

func nonNilTolerations(t []model.Toleration) []model.Toleration {
	if t == nil {
		return []model.Toleration{}
	}
	return t
}

func (s *Store) DeletePod(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.deletePodLocked(id)
}

func (s *Store) deletePodLocked(id string) {
	p, ok := s.pods[id]
	if !ok {
		return
	}
	if p.NodeID != "" {
		if n, ok := s.nodes[p.NodeID]; ok {
			n.UsedCPU -= p.Resources.Requests.CPU
			n.UsedMem -= p.Resources.Requests.Memory
			n.PodIDs = removeStr(n.PodIDs, id)
		}
	}
	delete(s.pods, id)
}

func (s *Store) ApplyScheduleResult(pod *model.Pod, trace *model.ScheduleTrace) {
	s.mu.Lock()
	defer s.mu.Unlock()
	// Use the stored pod reference by ID, not the caller's pointer
	p, ok := s.pods[pod.ID]
	if !ok {
		return
	}
	p.ScheduleTrace = trace
	if trace.SelectedNode == "" {
		p.Phase = model.PodFailed
		s.log(model.LevelWarn, fmt.Sprintf("pod/%s unschedulable: %s", p.Name, trace.FailReason), p.Namespace, "pod/"+p.Name)
		return
	}
	n, nodeOK := s.nodes[trace.SelectedNode]
	if !nodeOK {
		p.Phase = model.PodFailed
		p.ScheduleTrace.FailReason = "node disappeared before binding"
		return
	}
	n.UsedCPU += p.Resources.Requests.CPU
	n.UsedMem += p.Resources.Requests.Memory
	n.PodIDs = append(n.PodIDs, p.ID)
	p.NodeID = trace.SelectedNode
	p.Phase = model.PodRunning
	// Sync caller's pointer with final state
	pod.NodeID = p.NodeID
	pod.Phase = p.Phase
	pod.ScheduleTrace = p.ScheduleTrace
	s.log(model.LevelInfo, fmt.Sprintf("pod/%s scheduled → %s", p.Name, trace.SelectedNode), p.Namespace, "pod/"+p.Name)
}

func (s *Store) AllPods() []*model.Pod {
	out := make([]*model.Pod, 0, len(s.pods))
	for _, p := range s.pods {
		out = append(out, p)
	}
	return out
}

func (s *Store) FailedPods() []*model.Pod {
	s.mu.RLock()
	defer s.mu.RUnlock()
	var out []*model.Pod
	for _, p := range s.pods {
		if p.Phase == model.PodFailed {
			out = append(out, p)
		}
	}
	return out
}

// ── Autoscaler config ─────────────────────────────────────────────────────────

func (s *Store) GetAutoscalerConfig() model.AutoscalerConfig {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.autoscalerConfig
}

func (s *Store) SetAutoscalerConfig(cfg model.AutoscalerConfig) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.autoscalerConfig = cfg
	s.log(model.LevelInfo, fmt.Sprintf("autoscaler mode set to %q", cfg.Mode), "", "")
}

func (s *Store) PodsOwnedBy(kind, name, ns string) []*model.Pod {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.podsOwnedByLocked(kind, name, ns)
}

// ── ReplicaSets ───────────────────────────────────────────────────────────────

func (s *Store) AddReplicaSet(rs *model.ReplicaSet) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rs.ID == "" {
		rs.ID = s.genID()
	}
	rs.CreatedAt = time.Now()
	s.replicaSets[rsKey(rs.Namespace, rs.Name)] = rs
}

func (s *Store) GetReplicaSet(ns, name string) (*model.ReplicaSet, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	rs, ok := s.replicaSets[rsKey(ns, name)]
	return rs, ok
}

func (s *Store) DeleteReplicaSet(ns, name string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.replicaSets, rsKey(ns, name))
}

func (s *Store) SetReplicaSetDesired(ns, name string, desired int) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if rs, ok := s.replicaSets[rsKey(ns, name)]; ok {
		rs.DesiredReplicas = desired
	}
}

func (s *Store) SetDeploymentActiveRS(ns, depName, rsName string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if d, ok := s.deployments[rsKey(ns, depName)]; ok {
		d.ActiveRS = rsName
	}
}

func (s *Store) AllReplicaSets() []*model.ReplicaSet {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]*model.ReplicaSet, 0, len(s.replicaSets))
	for _, rs := range s.replicaSets {
		cp := *rs
		out = append(out, &cp)
	}
	return out
}

// ── Deployments ───────────────────────────────────────────────────────────────

func (s *Store) AddDeployment(d *model.Deployment) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := rsKey(d.Namespace, d.Name)
	if _, exists := s.deployments[key]; exists {
		return fmt.Errorf("deployment %q already exists in namespace %q", d.Name, d.Namespace)
	}
	if _, ok := s.namespaces[d.Namespace]; !ok {
		return fmt.Errorf("namespace %q not found", d.Namespace)
	}
	if d.ID == "" {
		d.ID = s.genID()
	}
	d.CreatedAt = time.Now()
	s.deployments[key] = d
	s.log(model.LevelInfo, fmt.Sprintf("deployment/%s created (%d replicas)", d.Name, d.Replicas), d.Namespace, "deployment/"+d.Name)
	return nil
}

func (s *Store) GetDeployment(ns, name string) (*model.Deployment, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	d, ok := s.deployments[rsKey(ns, name)]
	return d, ok
}

func (s *Store) ScaleDeployment(ns, name string, replicas int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	d, ok := s.deployments[rsKey(ns, name)]
	if !ok {
		return fmt.Errorf("deployment %q not found", name)
	}
	d.Replicas = replicas
	s.log(model.LevelInfo, fmt.Sprintf("deployment/%s scaled to %d", name, replicas), ns, "deployment/"+name)
	return nil
}

func (s *Store) DeleteDeployment(ns, name string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	key := rsKey(ns, name)
	d, ok := s.deployments[key]
	if !ok {
		return fmt.Errorf("deployment %q not found", name)
	}
	// Delete owned RS and pods
	rsName := d.ActiveRS
	if rsName != "" {
		rsK := rsKey(ns, rsName)
		if rs, ok := s.replicaSets[rsK]; ok {
			owned := s.podsOwnedByLocked("ReplicaSet", rs.Name, ns)
			for _, p := range owned {
				s.deletePodLocked(p.ID)
			}
			delete(s.replicaSets, rsK)
		}
	}
	delete(s.deployments, key)
	s.log(model.LevelInfo, fmt.Sprintf("deployment/%s deleted", name), ns, "deployment/"+name)
	return nil
}

func (s *Store) AllDeployments() []*model.Deployment {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]*model.Deployment, 0, len(s.deployments))
	for _, d := range s.deployments {
		cp := *d
		out = append(out, &cp)
	}
	return out
}

// ── Namespaces ────────────────────────────────────────────────────────────────

func (s *Store) AddNamespace(ns *model.Namespace) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, exists := s.namespaces[ns.Name]; exists {
		return fmt.Errorf("namespace %q already exists", ns.Name)
	}
	if ns.Labels == nil {
		ns.Labels = make(model.Labels)
	}
	s.namespaces[ns.Name] = ns
	s.log(model.LevelInfo, fmt.Sprintf("namespace/%s created", ns.Name), ns.Name, "namespace/"+ns.Name)
	return nil
}

func (s *Store) SetNamespaceQuota(name string, q *model.ResourceQuota) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	ns, ok := s.namespaces[name]
	if !ok {
		return fmt.Errorf("namespace %q not found", name)
	}
	ns.Quota = q
	s.log(model.LevelInfo, fmt.Sprintf("namespace/%s quota updated", name), name, "namespace/"+name)
	return nil
}

func (s *Store) DeleteNamespace(name string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.namespaces[name]; !ok {
		return fmt.Errorf("namespace %q not found", name)
	}
	// Check for pods
	for _, p := range s.pods {
		if p.Namespace == name {
			return fmt.Errorf("namespace %q still has pods; delete them first", name)
		}
	}
	delete(s.namespaces, name)
	s.log(model.LevelInfo, fmt.Sprintf("namespace/%s deleted", name), name, "namespace/"+name)
	return nil
}

// ── Quota helpers ─────────────────────────────────────────────────────────────

func (s *Store) quotaUsageLocked(ns string) model.ResourceQuota {
	var usage model.ResourceQuota
	for _, p := range s.pods {
		if p.Namespace == ns && p.Phase == model.PodRunning {
			usage.UsedCPU += p.Resources.Requests.CPU
			usage.UsedMemory += p.Resources.Requests.Memory
			usage.UsedPods++
		}
	}
	return usage
}

func (s *Store) podsOwnedByLocked(kind, name, ns string) []*model.Pod {
	var out []*model.Pod
	for _, p := range s.pods {
		if p.Namespace == ns && p.OwnerRef != nil && p.OwnerRef.Kind == kind && p.OwnerRef.Name == name {
			out = append(out, p)
		}
	}
	return out
}

// ── Usage simulation ─────────────────────────────────────────────────────────

func (s *Store) SetPodSimulation(id string, mode model.UsageMode, targetCPU, targetMem int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	p, ok := s.pods[id]
	if !ok {
		return fmt.Errorf("pod %q not found", id)
	}
	p.UsageMode = mode
	p.TargetCPU = targetCPU
	p.TargetMem = targetMem
	if mode == model.UsageModeFixed {
		p.ActualCPU = targetCPU
		p.ActualMem = targetMem
	} else if mode == model.UsageModeNone {
		p.ActualCPU = 0
		p.ActualMem = 0
	}
	return nil
}

func (s *Store) SetDeploymentSimulation(ns, name string, mode model.UsageMode, targetCPU, targetMem int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	dep, ok := s.deployments[rsKey(ns, name)]
	if !ok {
		return fmt.Errorf("deployment %q not found in namespace %q", name, ns)
	}
	rsName := fmt.Sprintf("%s-rs", dep.Name)
	pods := s.podsOwnedByLocked("ReplicaSet", rsName, ns)
	for _, p := range pods {
		p.UsageMode = mode
		p.TargetCPU = targetCPU
		p.TargetMem = targetMem
		if mode == model.UsageModeFixed {
			p.ActualCPU = targetCPU
			p.ActualMem = targetMem
		} else if mode == model.UsageModeNone {
			p.ActualCPU = 0
			p.ActualMem = 0
		}
	}
	return nil
}

// TickSimulation updates ActualCPU/ActualMem for all pods with random usage mode.
func (s *Store) TickSimulation() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, p := range s.pods {
		if p.Phase != model.PodRunning || p.UsageMode != model.UsageModeRandom {
			continue
		}
		maxCPU := p.TargetCPU
		if maxCPU <= 0 {
			maxCPU = p.Resources.Requests.CPU
		}
		maxMem := p.TargetMem
		if maxMem <= 0 {
			maxMem = p.Resources.Requests.Memory
		}
		if maxCPU > 0 {
			p.ActualCPU = rand.Intn(maxCPU + 1)
		}
		if maxMem > 0 {
			p.ActualMem = rand.Intn(maxMem + 1)
		}
	}
}

// ── Logging ───────────────────────────────────────────────────────────────────

func (s *Store) Log(level model.EventLevel, msg, ns, obj string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.log(level, msg, ns, obj)
}

func (s *Store) log(level model.EventLevel, msg, ns, obj string) {
	s.events = append(s.events, model.Event{
		Time:      time.Now(),
		Message:   msg,
		Level:     level,
		Namespace: ns,
		Object:    obj,
	})
	if len(s.events) > 300 {
		s.events = s.events[len(s.events)-300:]
	}
}

// ── Snapshot ──────────────────────────────────────────────────────────────────

func (s *Store) Snapshot() ClusterState {
	s.mu.RLock()
	defer s.mu.RUnlock()

	nodes := make([]*model.Node, 0, len(s.nodes))
	for _, n := range s.nodes {
		// Recompute derived fields from pod data
		copy := *n
		copy.UsedCPU = 0
		copy.UsedMem = 0
		copy.PodIDs = []string{}
		for _, p := range s.pods {
			if p.NodeID == n.ID && p.Phase == model.PodRunning {
				copy.UsedCPU += p.Resources.Requests.CPU
				copy.UsedMem += p.Resources.Requests.Memory
				copy.PodIDs = append(copy.PodIDs, p.ID)
			}
		}
		nodes = append(nodes, &copy)
	}

	pods := make([]*model.Pod, 0, len(s.pods))
	for _, p := range s.pods {
		cp := *p
		pods = append(pods, &cp)
	}

	rsList := make([]*model.ReplicaSet, 0, len(s.replicaSets))
	for _, rs := range s.replicaSets {
		cp := *rs
		// Compute readyReplicas
		cp.ReadyReplicas = 0
		for _, p := range s.pods {
			if p.Namespace == rs.Namespace && p.OwnerRef != nil && p.OwnerRef.Kind == "ReplicaSet" && p.OwnerRef.Name == rs.Name && p.Phase == model.PodRunning {
				cp.ReadyReplicas++
			}
		}
		rsList = append(rsList, &cp)
	}

	depList := make([]*model.Deployment, 0, len(s.deployments))
	for _, d := range s.deployments {
		cp := *d
		depList = append(depList, &cp)
	}

	nsList := make([]*model.Namespace, 0, len(s.namespaces))
	for _, ns := range s.namespaces {
		cp := *ns
		if cp.Quota != nil {
			usage := s.quotaUsageLocked(ns.Name)
			q := *cp.Quota
			q.UsedCPU = usage.UsedCPU
			q.UsedMemory = usage.UsedMemory
			q.UsedPods = usage.UsedPods
			cp.Quota = &q
		}
		nsList = append(nsList, &cp)
	}

	events := make([]model.Event, len(s.events))
	copy(events, s.events)

	return ClusterState{
		Nodes:            nodes,
		Pods:             pods,
		ReplicaSets:      rsList,
		Deployments:      depList,
		Namespaces:       nsList,
		Events:           events,
		SchedulerMode:    s.SchedulerMode,
		AutoscalerConfig: s.autoscalerConfig,
	}
}

func removeStr(slice []string, s string) []string {
	out := slice[:0]
	for _, v := range slice {
		if v != s {
			out = append(out, v)
		}
	}
	return out
}
