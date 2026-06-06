package api

import (
	"encoding/json"
	"net/http"
	"schedule-simulator/model"
)

func (h *Handler) handlePods(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, h.store.Snapshot().Pods)
	case http.MethodPost:
		var body struct {
			Name        string               `json:"name"`
			Namespace   string               `json:"namespace"`
			CPU         int                  `json:"cpu"`
			Memory      int                  `json:"memory"`
			Labels      model.Labels         `json:"labels"`
			Tolerations []model.Toleration   `json:"tolerations"`
			Affinity    *model.Affinity      `json:"affinity"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if body.Name == "" || body.CPU <= 0 || body.Memory <= 0 {
			writeError(w, http.StatusBadRequest, "name, cpu, and memory are required")
			return
		}
		if body.Namespace == "" {
			body.Namespace = "default"
		}
		pod := &model.Pod{
			Name:      body.Name,
			Namespace: body.Namespace,
			Labels:    body.Labels,
			Resources: model.ResourceRequirements{
				Requests: model.ResourceList{CPU: body.CPU, Memory: body.Memory},
				Limits:   model.ResourceList{CPU: body.CPU, Memory: body.Memory},
			},
			Tolerations: body.Tolerations,
			Affinity:    body.Affinity,
		}
		if err := h.store.AddPod(pod); err != nil {
			writeError(w, http.StatusUnprocessableEntity, err.Error())
			return
		}
		nodes := h.store.ReadyNodes()
		allPods := h.store.AllPods()
		trace := h.sched.Schedule(pod, nodes, allPods)
		h.store.ApplyScheduleResult(pod, trace)
		writeJSON(w, http.StatusCreated, pod)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (h *Handler) handlePod(w http.ResponseWriter, r *http.Request) {
	segs := pathSegments(r, "/api/pods/")
	if len(segs) == 0 {
		writeError(w, http.StatusBadRequest, "pod ID required")
		return
	}
	podID := segs[0]

	if len(segs) == 2 && segs[1] == "simulate" {
		if r.Method != http.MethodPatch {
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		var body struct {
			Mode      model.UsageMode `json:"mode"`
			TargetCPU int             `json:"targetCpu"`
			TargetMem int             `json:"targetMem"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if err := h.store.SetPodSimulation(podID, body.Mode, body.TargetCPU, body.TargetMem); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}

	switch r.Method {
	case http.MethodDelete:
		h.store.DeletePod(podID)
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}
