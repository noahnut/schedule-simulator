package scheduler

import "schedule-simulator/model"

type FilterPlugin interface {
	Name() string
	Filter(pod *model.Pod, node *model.Node, allPods []*model.Pod) (passed bool, reason string)
}

type ScorePlugin interface {
	Name() string
	Score(pod *model.Pod, node *model.Node, allPods []*model.Pod) float64
	Weight() float64
}

type Scheduler struct {
	Filters []FilterPlugin
	Scorers []ScorePlugin
}

func (s *Scheduler) Schedule(pod *model.Pod, nodes []*model.Node, allPods []*model.Pod) *model.ScheduleTrace {
	trace := &model.ScheduleTrace{}

	var feasible []*model.Node
	for _, node := range nodes {
		allPassed := true
		for _, f := range s.Filters {
			passed, reason := f.Filter(pod, node, allPods)
			trace.FilteredNodes = append(trace.FilteredNodes, model.FilterResult{
				NodeID: node.ID,
				Plugin: f.Name(),
				Passed: passed,
				Reason: reason,
			})
			if !passed {
				allPassed = false
				break
			}
		}
		if allPassed {
			feasible = append(feasible, node)
		}
	}

	if len(feasible) == 0 {
		trace.FailReason = "no feasible nodes after filtering"
		return trace
	}

	totalWeight := 0.0
	for _, sc := range s.Scorers {
		totalWeight += sc.Weight()
	}

	nodeScores := make(map[string]float64, len(feasible))
	for _, node := range feasible {
		var pluginScores []model.PluginScoreResult
		score := 0.0
		for _, sc := range s.Scorers {
			raw := sc.Score(pod, node, allPods)
			score += raw * sc.Weight()
			pluginScores = append(pluginScores, model.PluginScoreResult{
				Plugin:   sc.Name(),
				RawScore: raw,
				Weight:   sc.Weight(),
			})
		}
		if totalWeight > 0 {
			score /= totalWeight
		}
		nodeScores[node.ID] = score
		trace.ScoredNodes = append(trace.ScoredNodes, model.ScoreResult{
			NodeID:       node.ID,
			Score:        score,
			PluginScores: pluginScores,
		})
	}

	best := feasible[0]
	for _, n := range feasible[1:] {
		if nodeScores[n.ID] > nodeScores[best.ID] {
			best = n
		}
	}
	trace.SelectedNode = best.ID
	return trace
}
