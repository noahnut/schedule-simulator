package api

import (
	"encoding/json"
	"net/http"
	"schedule-simulator/model"
)

func (h *Handler) handleNodes(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, h.store.Snapshot().Nodes)
	case http.MethodPost:
		var body struct {
			ID     string       `json:"id"`
			CPU    int          `json:"cpu"`
			Memory int          `json:"memory"`
			Labels model.Labels `json:"labels"`
			Taints []model.Taint `json:"taints"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if body.ID == "" || body.CPU <= 0 || body.Memory <= 0 {
			writeError(w, http.StatusBadRequest, "id, cpu, and memory are required")
			return
		}
		n := &model.Node{
			ID:       body.ID,
			Labels:   body.Labels,
			Taints:   body.Taints,
			Capacity: model.ResourceList{CPU: body.CPU, Memory: body.Memory},
		}
		if err := h.store.AddNode(n); err != nil {
			writeError(w, http.StatusConflict, err.Error())
			return
		}
		writeJSON(w, http.StatusCreated, n)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (h *Handler) handleNode(w http.ResponseWriter, r *http.Request) {
	segs := pathSegments(r, "/api/nodes/")
	if len(segs) == 0 {
		writeError(w, http.StatusBadRequest, "node ID required")
		return
	}
	nodeID := segs[0]

	if len(segs) == 1 && r.Method == http.MethodPatch {
		// PATCH /api/nodes/:id — update capacity, labels, taints, condition
		var body struct {
			CPU       int                 `json:"cpu"`
			Memory    int                 `json:"memory"`
			Labels    model.Labels        `json:"labels"`
			Taints    []model.Taint       `json:"taints"`
			Condition model.NodeCondition `json:"condition"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if err := h.store.UpdateNode(nodeID, body.CPU, body.Memory, body.Labels, body.Taints, body.Condition); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}

	if len(segs) == 2 && segs[1] == "taints" {
		// PATCH /api/nodes/:id/taints
		if r.Method != http.MethodPatch {
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		var body struct {
			Taints []model.Taint `json:"taints"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if err := h.store.UpdateNodeTaints(nodeID, body.Taints); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}

	switch r.Method {
	case http.MethodDelete:
		if err := h.store.RemoveNode(nodeID); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}
