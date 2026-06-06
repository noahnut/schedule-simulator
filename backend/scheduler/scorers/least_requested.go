package scorers

import "schedule-simulator/model"

type LeastRequestedScorer struct{}

func (LeastRequestedScorer) Name() string   { return "LeastRequested" }
func (LeastRequestedScorer) Weight() float64 { return 1.0 }

func (LeastRequestedScorer) Score(_ *model.Pod, node *model.Node, _ []*model.Pod) float64 {
	cpuScore := 0.0
	if node.Capacity.CPU > 0 {
		cpuScore = float64(node.FreeCPU()) / float64(node.Capacity.CPU)
	}
	memScore := 0.0
	if node.Capacity.Memory > 0 {
		memScore = float64(node.FreeMem()) / float64(node.Capacity.Memory)
	}
	return ((cpuScore + memScore) / 2.0) * 100
}
