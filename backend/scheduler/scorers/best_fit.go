package scorers

import "schedule-simulator/model"

type BestFitScorer struct{}

func (BestFitScorer) Name() string   { return "BestFit" }
func (BestFitScorer) Weight() float64 { return 1.0 }

func (BestFitScorer) Score(_ *model.Pod, node *model.Node, _ []*model.Pod) float64 {
	cpuScore := 0.0
	if node.Capacity.CPU > 0 {
		cpuScore = float64(node.UsedCPU) / float64(node.Capacity.CPU)
	}
	memScore := 0.0
	if node.Capacity.Memory > 0 {
		memScore = float64(node.UsedMem) / float64(node.Capacity.Memory)
	}
	return ((cpuScore + memScore) / 2.0) * 100
}
