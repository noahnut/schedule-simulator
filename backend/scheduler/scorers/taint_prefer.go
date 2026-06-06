package scorers

import "schedule-simulator/model"

type TaintPreferNoScheduleScorer struct{}

func (TaintPreferNoScheduleScorer) Name() string    { return "TaintPreferNoSchedule" }
func (TaintPreferNoScheduleScorer) Weight() float64 { return 1.0 }

func (TaintPreferNoScheduleScorer) Score(pod *model.Pod, node *model.Node, _ []*model.Pod) float64 {
	penalty := 0
	for _, taint := range node.Taints {
		if taint.Effect != model.TaintPreferNoSchedule {
			continue
		}
		tolerated := false
		for _, t := range pod.Tolerations {
			if t.Tolerates(taint) {
				tolerated = true
				break
			}
		}
		if !tolerated {
			penalty += 10
		}
	}
	if score := 100 - penalty; score > 0 {
		return float64(score)
	}
	return 0
}
