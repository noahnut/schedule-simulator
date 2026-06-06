package filters

import "schedule-simulator/model"

type NodeReadyFilter struct{}

func (NodeReadyFilter) Name() string { return "NodeReady" }
func (NodeReadyFilter) Filter(_ *model.Pod, node *model.Node, _ []*model.Pod) (bool, string) {
	if node.Condition != model.NodeReady {
		return false, "node is not Ready"
	}
	return true, ""
}
