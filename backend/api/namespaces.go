package api

import (
	"encoding/json"
	"net/http"
	"schedule-simulator/model"
)

func (h *Handler) handleNamespaces(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, h.store.Snapshot().Namespaces)
	case http.MethodPost:
		var body struct {
			Name   string              `json:"name"`
			Labels model.Labels        `json:"labels"`
			Quota  *model.ResourceQuota `json:"quota"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if body.Name == "" {
			writeError(w, http.StatusBadRequest, "name is required")
			return
		}
		ns := &model.Namespace{Name: body.Name, Labels: body.Labels, Quota: body.Quota}
		if err := h.store.AddNamespace(ns); err != nil {
			writeError(w, http.StatusConflict, err.Error())
			return
		}
		writeJSON(w, http.StatusCreated, ns)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}

func (h *Handler) handleNamespace(w http.ResponseWriter, r *http.Request) {
	segs := pathSegments(r, "/api/namespaces/")
	if len(segs) == 0 {
		writeError(w, http.StatusBadRequest, "namespace name required")
		return
	}
	nsName := segs[0]

	if len(segs) == 2 && segs[1] == "quota" {
		if r.Method != http.MethodPut {
			writeError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}
		var q model.ResourceQuota
		if err := json.NewDecoder(r.Body).Decode(&q); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		if err := h.store.SetNamespaceQuota(nsName, &q); err != nil {
			writeError(w, http.StatusNotFound, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}

	switch r.Method {
	case http.MethodDelete:
		if err := h.store.DeleteNamespace(nsName); err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}
