package filters

import (
	"fmt"
	"schedule-simulator/model"
)

type ResourceFilter struct{}

func (ResourceFilter) Name() string { return "ResourceFit" }
func (ResourceFilter) Filter(pod *model.Pod, node *model.Node, _ []*model.Pod) (bool, string) {
	if node.FreeCPU() < pod.Resources.Requests.CPU {
		return false, fmt.Sprintf("insufficient CPU: need %dm, free %dm", pod.Resources.Requests.CPU, node.FreeCPU())
	}
	if node.FreeMem() < pod.Resources.Requests.Memory {
		return false, fmt.Sprintf("insufficient memory: need %dMiB, free %dMiB", pod.Resources.Requests.Memory, node.FreeMem())
	}
	return true, ""
}
