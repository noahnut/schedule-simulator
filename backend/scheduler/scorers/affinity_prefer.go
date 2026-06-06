package scorers

import "schedule-simulator/model"

// AffinityPreferredScorer adds score for preferred pod affinity matches
// and deducts score for preferred pod anti-affinity matches.
type AffinityPreferredScorer struct{}

func (AffinityPreferredScorer) Name() string    { return "AffinityPreferred" }
func (AffinityPreferredScorer) Weight() float64 { return 1.0 }

func (AffinityPreferredScorer) Score(pod *model.Pod, node *model.Node, allPods []*model.Pod) float64 {
	if pod.Affinity == nil {
		return 50
	}
	score := 50.0

	if pa := pod.Affinity.PodAffinity; pa != nil {
		for _, wt := range pa.PreferredDuringScheduling {
			if preferredAffinityMatch(wt.Term, node, allPods) {
				score += float64(wt.Weight) / 2
			}
		}
	}

	if paa := pod.Affinity.PodAntiAffinity; paa != nil {
		for _, wt := range paa.PreferredDuringScheduling {
			if preferredAffinityMatch(wt.Term, node, allPods) {
				score -= float64(wt.Weight) / 2
			}
		}
	}

	if score > 100 {
		return 100
	}
	if score < 0 {
		return 0
	}
	return score
}

func preferredAffinityMatch(term model.PodAffinityTerm, node *model.Node, allPods []*model.Pod) bool {
	for _, p := range allPods {
		if p.Phase != model.PodRunning {
			continue
		}
		if !model.Labels(p.Labels).Matches(term.LabelSelector) {
			continue
		}
		if term.TopologyKey == "kubernetes.io/hostname" && p.NodeID == node.ID {
			return true
		}
	}
	return false
}
