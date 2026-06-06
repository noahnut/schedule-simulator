package scheduler

import (
	"schedule-simulator/scheduler/filters"
	"schedule-simulator/scheduler/scorers"
)

func NewLeastRequested() *Scheduler {
	return &Scheduler{
		Filters: []FilterPlugin{
			filters.NodeReadyFilter{},
			filters.ResourceFilter{},
			filters.TolerationFilter{},
			filters.PodAffinityFilter{},
			filters.PodAntiAffinityFilter{},
		},
		Scorers: []ScorePlugin{
			scorers.LeastRequestedScorer{},
			scorers.TaintPreferNoScheduleScorer{},
			scorers.AffinityPreferredScorer{},
		},
	}
}

func NewBestFit() *Scheduler {
	return &Scheduler{
		Filters: []FilterPlugin{
			filters.NodeReadyFilter{},
			filters.ResourceFilter{},
			filters.TolerationFilter{},
			filters.PodAffinityFilter{},
			filters.PodAntiAffinityFilter{},
		},
		Scorers: []ScorePlugin{
			scorers.BestFitScorer{},
			scorers.TaintPreferNoScheduleScorer{},
			scorers.AffinityPreferredScorer{},
		},
	}
}
