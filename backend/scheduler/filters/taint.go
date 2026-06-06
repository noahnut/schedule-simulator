package filters

import (
	"fmt"
	"schedule-simulator/model"
)

type TolerationFilter struct{}

func (TolerationFilter) Name() string { return "TaintToleration" }
func (TolerationFilter) Filter(pod *model.Pod, node *model.Node, _ []*model.Pod) (bool, string) {
	for _, taint := range node.Taints {
		if taint.Effect == model.TaintPreferNoSchedule {
			continue // handled by scorer
		}
		tolerated := false
		for _, t := range pod.Tolerations {
			if t.Tolerates(taint) {
				tolerated = true
				break
			}
		}
		if !tolerated {
			return false, fmt.Sprintf("node taint %s=%s:%s not tolerated", taint.Key, taint.Value, taint.Effect)
		}
	}
	return true, ""
}
