package controller

import (
	"fmt"
	"schedule-simulator/model"
	"schedule-simulator/scheduler"
	"schedule-simulator/store"
	"time"
)

type ReplicaSetController struct {
	store *store.Store
	sched *scheduler.Scheduler
}

func (c *ReplicaSetController) Reconcile(rs *model.ReplicaSet) {
	owned := c.store.PodsOwnedBy("ReplicaSet", rs.Name, rs.Namespace)

	running := 0
	for _, p := range owned {
		if p.Phase == model.PodRunning || p.Phase == model.PodPending {
			running++
		}
	}

	delta := rs.DesiredReplicas - running

	if delta > 0 {
		nodes := c.store.ReadyNodes()
		allPods := c.store.AllPods()
		for i := 0; i < delta; i++ {
			pod := podFromTemplate(rs)
			if err := c.store.AddPod(pod); err != nil {
				c.store.Log(model.LevelError, fmt.Sprintf("rs/%s: scale up failed: %v", rs.Name, err), rs.Namespace, "replicaset/"+rs.Name)
				continue
			}
			trace := c.sched.Schedule(pod, nodes, allPods)
			c.store.ApplyScheduleResult(pod, trace)
		}
	} else if delta < 0 {
		// Scale down: remove most-recently-created excess pods
		sort := owned
		toDelete := sort[len(sort)+delta:]
		for _, p := range toDelete {
			c.store.DeletePod(p.ID)
		}
		if -delta > 0 {
			c.store.Log(model.LevelInfo, fmt.Sprintf("rs/%s: scaled down by %d", rs.Name, -delta), rs.Namespace, "replicaset/"+rs.Name)
		}
	}
}

func podFromTemplate(rs *model.ReplicaSet) *model.Pod {
	labels := make(model.Labels)
	for k, v := range rs.Template.Labels {
		labels[k] = v
	}
	tols := make([]model.Toleration, len(rs.Template.Tolerations))
	copy(tols, rs.Template.Tolerations)

	return &model.Pod{
		Name:      fmt.Sprintf("%s-%s", rs.Name, shortID()),
		Namespace: rs.Namespace,
		Labels:    labels,
		Resources: rs.Template.Resources,
		Tolerations: tols,
		Affinity:  rs.Template.Affinity,
		OwnerRef:  &model.OwnerRef{Kind: "ReplicaSet", Name: rs.Name},
		CreatedAt: time.Now(),
	}
}

var idCounter int

func shortID() string {
	idCounter++
	return fmt.Sprintf("%04x", idCounter)
}
