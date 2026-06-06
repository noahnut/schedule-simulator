package api

import (
	"encoding/json"
	"net/http"
)

func (h *Handler) handleScheduler(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, map[string]string{
			"mode": h.store.SchedulerMode,
		})
	case http.MethodPost:
		var body struct {
			Mode string `json:"mode"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		sched, ok := h.schedMap[body.Mode]
		if !ok {
			writeError(w, http.StatusBadRequest, "unknown scheduler mode: "+body.Mode)
			return
		}
		h.sched = sched
		h.store.SchedulerMode = body.Mode
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}
