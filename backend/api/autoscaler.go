package api

import (
	"encoding/json"
	"net/http"
	"schedule-simulator/model"
)

func (h *Handler) handleAutoscaler(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		writeJSON(w, http.StatusOK, h.store.GetAutoscalerConfig())
	case http.MethodPost:
		var cfg model.AutoscalerConfig
		if err := json.NewDecoder(r.Body).Decode(&cfg); err != nil {
			writeError(w, http.StatusBadRequest, "invalid JSON")
			return
		}
		h.store.SetAutoscalerConfig(cfg)
		w.WriteHeader(http.StatusNoContent)
	default:
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
	}
}
