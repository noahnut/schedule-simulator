package model

type AutoscalerMode string

const (
	AutoscalerOff  AutoscalerMode = "off"
	AutoscalerCA   AutoscalerMode = "cluster-autoscaler"
	AutoscalerKarp AutoscalerMode = "karpenter"
)

// NodeGroup is a CA node-group template (a fixed-size node pool).
type NodeGroup struct {
	Name     string  `json:"name"`
	CPU      int     `json:"cpu"`      // millicores
	Memory   int     `json:"memory"`   // MiB
	MinNodes int     `json:"minNodes"` // keep at least this many nodes alive
	MaxNodes int     `json:"maxNodes"` // never exceed this many nodes (0 = unlimited)
	Labels   Labels  `json:"labels"`
	Taints   []Taint `json:"taints"`
}

// InstanceType is a Karpenter instance type the provisioner may choose from.
type InstanceType struct {
	Name   string `json:"name"`
	CPU    int    `json:"cpu"`    // millicores
	Memory int    `json:"memory"` // MiB
}

type AutoscalerConfig struct {
	Mode AutoscalerMode `json:"mode"`
	// Cluster Autoscaler: list of node groups to scale from.
	NodeGroups []NodeGroup `json:"nodeGroups"`
	// Karpenter: instance types to bin-pack onto.
	InstanceTypes []InstanceType `json:"instanceTypes"`
	// ScaleDown removes empty (no-pod) nodes automatically.
	ScaleDown bool `json:"scaleDown"`
}
