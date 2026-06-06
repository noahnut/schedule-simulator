package controller

import (
	"schedule-simulator/scheduler"
	"schedule-simulator/store"
	"time"
)

func RunControllerLoop(st *store.Store, sched *scheduler.Scheduler, interval time.Duration) {
	ticker := time.NewTicker(interval)
	for range ticker.C {
		Tick(st, sched)
	}
}

// Tick runs one controller cycle synchronously. Exported so tests can call it directly.
func Tick(st *store.Store, sched *scheduler.Scheduler) {
	rsCtrl := &ReplicaSetController{store: st, sched: sched}
	depCtrl := &DeploymentController{store: st}

	for _, dep := range st.AllDeployments() {
		depCtrl.Reconcile(dep)
	}
	for _, rs := range st.AllReplicaSets() {
		rsCtrl.Reconcile(rs)
	}
}
