package main

import (
	"log"
	"net/http"
	"schedule-simulator/api"
	"schedule-simulator/autoscaler"
	"schedule-simulator/controller"
	"schedule-simulator/model"
	"schedule-simulator/scheduler"
	"schedule-simulator/store"
	"time"
)

func main() {
	st := store.New()

	schedulers := map[string]*scheduler.Scheduler{
		"least-requested": scheduler.NewLeastRequested(),
		"best-fit":        scheduler.NewBestFit(),
	}
	defaultSched := schedulers["least-requested"]

	seed(st)

	go controller.RunControllerLoop(st, defaultSched, 500*time.Millisecond)
	go autoscaler.Run(st, defaultSched)
	go func() {
		for range time.Tick(2 * time.Second) {
			st.TickSimulation()
		}
	}()

	h := api.NewHandler(st, defaultSched, schedulers)
	mux := http.NewServeMux()
	h.RegisterRoutes(mux)

	log.Println("Backend listening on :8080")
	log.Fatal(http.ListenAndServe(":8080", mux))
}

func seed(st *store.Store) {
	// Namespaces
	st.AddNamespace(&model.Namespace{Name: "default"})
	st.AddNamespace(&model.Namespace{
		Name: "prod",
		Quota: &model.ResourceQuota{
			MaxCPU:    4000, // 4 cores
			MaxMemory: 4096, // 4 GiB
			MaxPods:   10,
		},
	})
	st.AddNamespace(&model.Namespace{Name: "dev"})

	// Nodes
	st.AddNode(&model.Node{
		ID:       "node-1",
		Labels:   model.Labels{"zone": "us-east"},
		Capacity: model.ResourceList{CPU: 4000, Memory: 8192},
	})
	st.AddNode(&model.Node{
		ID:       "node-2",
		Labels:   model.Labels{"zone": "us-east"},
		Capacity: model.ResourceList{CPU: 4000, Memory: 8192},
	})
	st.AddNode(&model.Node{
		ID:       "node-3",
		Labels:   model.Labels{"zone": "us-west"},
		Capacity: model.ResourceList{CPU: 4000, Memory: 8192},
		Taints: []model.Taint{
			{Key: "gpu", Value: "true", Effect: model.TaintNoSchedule},
		},
	})
	st.AddNode(&model.Node{
		ID:       "node-4",
		Labels:   model.Labels{"zone": "us-west"},
		Capacity: model.ResourceList{CPU: 4000, Memory: 8192},
	})

	// Deployment: nginx in default — controller loop will create pods
	st.AddDeployment(&model.Deployment{
		Name:      "nginx",
		Namespace: "default",
		Replicas:  2,
		Selector:  model.Labels{"app": "nginx"},
		Template: model.PodTemplate{
			Labels:    model.Labels{"app": "nginx"},
			Resources: model.ResourceRequirements{
				Requests: model.ResourceList{CPU: 250, Memory: 256},
				Limits:   model.ResourceList{CPU: 250, Memory: 256},
			},
		},
	})
}
