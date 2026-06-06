package model

import "time"

type Labels map[string]string

func (l Labels) Matches(selector Labels) bool {
	for k, v := range selector {
		if l[k] != v {
			return false
		}
	}
	return true
}

// ── Taints & Tolerations ──────────────────────────────────────────────────────

type TaintEffect string

const (
	TaintNoSchedule       TaintEffect = "NoSchedule"
	TaintPreferNoSchedule TaintEffect = "PreferNoSchedule"
	TaintNoExecute        TaintEffect = "NoExecute"
)

type Taint struct {
	Key    string      `json:"key"`
	Value  string      `json:"value"`
	Effect TaintEffect `json:"effect"`
}

type Toleration struct {
	Key      string      `json:"key"`
	Operator string      `json:"operator"` // "Equal" or "Exists"
	Value    string      `json:"value"`
	Effect   TaintEffect `json:"effect"` // empty = matches all effects
}

func (t Toleration) Tolerates(taint Taint) bool {
	if t.Effect != "" && t.Effect != taint.Effect {
		return false
	}
	if t.Operator == "Exists" {
		if t.Key == "" {
			return true // matches everything
		}
		return t.Key == taint.Key
	}
	// Equal (default)
	return t.Key == taint.Key && t.Value == taint.Value
}

// ── Affinity ──────────────────────────────────────────────────────────────────

type PodAffinityTerm struct {
	LabelSelector Labels `json:"labelSelector"`
	TopologyKey   string `json:"topologyKey"`
}

type WeightedPodAffinityTerm struct {
	Weight int             `json:"weight"`
	Term   PodAffinityTerm `json:"term"`
}

type PodAffinity struct {
	RequiredDuringScheduling  []PodAffinityTerm         `json:"requiredDuringScheduling,omitempty"`
	PreferredDuringScheduling []WeightedPodAffinityTerm `json:"preferredDuringScheduling,omitempty"`
}

type PodAntiAffinity struct {
	RequiredDuringScheduling  []PodAffinityTerm         `json:"requiredDuringScheduling,omitempty"`
	PreferredDuringScheduling []WeightedPodAffinityTerm `json:"preferredDuringScheduling,omitempty"`
}

type Affinity struct {
	PodAffinity     *PodAffinity     `json:"podAffinity,omitempty"`
	PodAntiAffinity *PodAntiAffinity `json:"podAntiAffinity,omitempty"`
}

// ── Resources ─────────────────────────────────────────────────────────────────

type ResourceList struct {
	CPU    int `json:"cpu"`    // millicores
	Memory int `json:"memory"` // MiB
}

type ResourceRequirements struct {
	Requests ResourceList `json:"requests"`
	Limits   ResourceList `json:"limits"`
}

// ── Node ──────────────────────────────────────────────────────────────────────

type NodeCondition string

const (
	NodeReady    NodeCondition = "Ready"
	NodeNotReady NodeCondition = "NotReady"
)

type Node struct {
	ID        string        `json:"id"`
	Labels    Labels        `json:"labels"`
	Taints    []Taint       `json:"taints"`
	Capacity  ResourceList  `json:"capacity"`
	Condition NodeCondition `json:"condition"`
	// Derived from running pods
	UsedCPU int      `json:"usedCpu"`
	UsedMem int      `json:"usedMem"`
	PodIDs  []string `json:"podIds"`
}

func (n *Node) FreeCPU() int { return n.Capacity.CPU - n.UsedCPU }
func (n *Node) FreeMem() int { return n.Capacity.Memory - n.UsedMem }

// ── Pod ───────────────────────────────────────────────────────────────────────

type PodPhase string

const (
	PodPending PodPhase = "Pending"
	PodRunning PodPhase = "Running"
	PodFailed  PodPhase = "Failed"
)

type OwnerRef struct {
	Kind string `json:"kind"`
	Name string `json:"name"`
}

type FilterResult struct {
	NodeID string `json:"nodeId"`
	Plugin string `json:"plugin"`
	Passed bool   `json:"passed"`
	Reason string `json:"reason,omitempty"`
}

type PluginScoreResult struct {
	Plugin   string  `json:"plugin"`
	RawScore float64 `json:"rawScore"` // 0–100 before weighting
	Weight   float64 `json:"weight"`
}

type ScoreResult struct {
	NodeID       string               `json:"nodeId"`
	Score        float64              `json:"score"` // final normalized total
	PluginScores []PluginScoreResult  `json:"pluginScores,omitempty"`
}

type ScheduleTrace struct {
	FilteredNodes []FilterResult `json:"filteredNodes"`
	ScoredNodes   []ScoreResult  `json:"scoredNodes,omitempty"`
	SelectedNode  string         `json:"selectedNode,omitempty"`
	FailReason    string         `json:"failReason,omitempty"`
}

// ── Usage simulation ─────────────────────────────────────────────────────────

type UsageMode string

const (
	UsageModeNone   UsageMode = ""
	UsageModeFixed  UsageMode = "fixed"
	UsageModeRandom UsageMode = "random"
)

type Pod struct {
	ID            string               `json:"id"`
	Name          string               `json:"name"`
	Namespace     string               `json:"namespace"`
	Labels        Labels               `json:"labels"`
	Resources     ResourceRequirements `json:"resources"`
	Tolerations   []Toleration         `json:"tolerations"`
	Affinity      *Affinity            `json:"affinity,omitempty"`
	NodeID        string               `json:"nodeId"`
	Phase         PodPhase             `json:"phase"`
	OwnerRef      *OwnerRef            `json:"ownerRef,omitempty"`
	CreatedAt     time.Time            `json:"createdAt"`
	ScheduleTrace *ScheduleTrace       `json:"scheduleTrace,omitempty"`
	// Simulated runtime usage (separate from scheduled requests)
	ActualCPU int       `json:"actualCpu"`
	ActualMem int       `json:"actualMem"`
	UsageMode UsageMode `json:"usageMode,omitempty"`
	TargetCPU int       `json:"targetCpu,omitempty"`
	TargetMem int       `json:"targetMem,omitempty"`
}

// ── PodTemplate (used by ReplicaSet/Deployment) ───────────────────────────────

type PodTemplate struct {
	Labels      Labels               `json:"labels"`
	Resources   ResourceRequirements `json:"resources"`
	Tolerations []Toleration         `json:"tolerations,omitempty"`
	Affinity    *Affinity            `json:"affinity,omitempty"`
}

// ── ReplicaSet ────────────────────────────────────────────────────────────────

type ReplicaSet struct {
	ID              string      `json:"id"`
	Name            string      `json:"name"`
	Namespace       string      `json:"namespace"`
	DesiredReplicas int         `json:"desiredReplicas"`
	ReadyReplicas   int         `json:"readyReplicas"` // computed
	Selector        Labels      `json:"selector"`
	Template        PodTemplate `json:"template"`
	CreatedAt       time.Time   `json:"createdAt"`
}

// ── Deployment ────────────────────────────────────────────────────────────────

type Deployment struct {
	ID        string      `json:"id"`
	Name      string      `json:"name"`
	Namespace string      `json:"namespace"`
	Replicas  int         `json:"replicas"`
	Selector  Labels      `json:"selector"`
	Template  PodTemplate `json:"template"`
	ActiveRS  string      `json:"activeReplicaSet"`
	CreatedAt time.Time   `json:"createdAt"`
}

// ── Namespace & ResourceQuota ─────────────────────────────────────────────────

type ResourceQuota struct {
	MaxCPU     int `json:"maxCpu"`
	MaxMemory  int `json:"maxMemory"`
	MaxPods    int `json:"maxPods"`
	UsedCPU    int `json:"usedCpu"`
	UsedMemory int `json:"usedMemory"`
	UsedPods   int `json:"usedPods"`
}

type Namespace struct {
	Name   string         `json:"name"`
	Labels Labels         `json:"labels"`
	Quota  *ResourceQuota `json:"quota,omitempty"`
}

// ── Events ────────────────────────────────────────────────────────────────────

type EventLevel string

const (
	LevelInfo  EventLevel = "info"
	LevelWarn  EventLevel = "warn"
	LevelError EventLevel = "error"
)

type Event struct {
	Time      time.Time  `json:"time"`
	Message   string     `json:"message"`
	Level     EventLevel `json:"level"`
	Namespace string     `json:"namespace,omitempty"`
	Object    string     `json:"object,omitempty"`
}
