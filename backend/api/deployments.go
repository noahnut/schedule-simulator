package api

import (
	"encoding/json"
	"net/http"
	"schedule-simulator/model"
)

func (h *Handler) handleDeployments(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, h.store.Snapshot().Deployments)
	case http.MethodPost:
		var body struct {
			Name      string           `json:"name"`
			Namespace string           `json:"namespace"`
			Replicas  int              `json:"replicas"`
			Selector  model.Labels     `json:"selector"`
			Template  model.PodTemplate `json:"template"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if body.Name == "" || body.Replicas <= 0 {
			writeError(w, http.StatusBadRequest, "name and replicas > 0 are required")
			return
		}
		if body.Namespace == "" {
			body.Namespace = "default"
		}
		dep := &model.Deployment{
			Name:      body.Name,
			Namespace: body.Namespace,
			Replicas:  body.Replicas,
			Selector:  body.Selector,
			Template:  body.Template,
		}
		if err := h.store.AddDeployment(dep); err != nil {
			writeError(w, http.StatusConflict, err.Error())
			return
		}
		writeJSON(w, http.StatusCreated, dep)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (h *Handler) handleDeployment(w http.ResponseWriter, r *http.Request) {
	segs := pathSegments(r, "/api/deployments/")
	if len(segs) == 0 {
		writeError(w, http.StatusBadRequest, "deployment name required")
		return
	}
	name := segs[0]
	ns := r.URL.Query().Get("namespace")
	if ns == "" {
		ns = "default"
	}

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
		if err := h.store.SetDeploymentSimulation(ns, name, body.Mode, body.TargetCPU, body.TargetMem); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}

	if len(segs) == 2 && segs[1] == "scale" {
		if r.Method != http.MethodPatch {
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		var body struct {
			Replicas int `json:"replicas"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if body.Replicas < 0 {
			writeError(w, http.StatusBadRequest, "replicas must be >= 0")
			return
		}
		if err := h.store.ScaleDeployment(ns, name, body.Replicas); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}

	switch r.Method {
	case http.MethodDelete:
		if err := h.store.DeleteDeployment(ns, name); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}
