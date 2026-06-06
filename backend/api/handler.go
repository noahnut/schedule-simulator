package api

import (
	"encoding/json"
	"net/http"
	"schedule-simulator/scheduler"
	"schedule-simulator/store"
	"strings"
)

type Handler struct {
	store *store.Store
	sched *scheduler.Scheduler
	schedMap map[string]*scheduler.Scheduler
}

func NewHandler(st *store.Store, defaultSched *scheduler.Scheduler, schedMap map[string]*scheduler.Scheduler) *Handler {
	return &Handler{store: st, sched: defaultSched, schedMap: schedMap}
}

func (h *Handler) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("/api/state", h.withCORS(h.handleState))
	mux.HandleFunc("/api/nodes", h.withCORS(h.handleNodes))
	mux.HandleFunc("/api/nodes/pool", h.withCORS(h.handleNodePool))
	mux.HandleFunc("/api/nodes/", h.withCORS(h.handleNode))
	mux.HandleFunc("/api/pods", h.withCORS(h.handlePods))
	mux.HandleFunc("/api/pods/", h.withCORS(h.handlePod))
	mux.HandleFunc("/api/deployments", h.withCORS(h.handleDeployments))
	mux.HandleFunc("/api/deployments/", h.withCORS(h.handleDeployment))
	mux.HandleFunc("/api/namespaces", h.withCORS(h.handleNamespaces))
	mux.HandleFunc("/api/namespaces/", h.withCORS(h.handleNamespace))
	mux.HandleFunc("/api/scheduler", h.withCORS(h.handleScheduler))
	mux.HandleFunc("/api/apply", h.withCORS(h.handleApply))
	mux.HandleFunc("/api/autoscaler", h.withCORS(h.handleAutoscaler))
}

func (h *Handler) withCORS(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next(w, r)
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

// pathSegment returns the URL path segment at position n (0-indexed after /api/resource/).
// e.g. /api/nodes/node-1/taints → segments: ["node-1", "taints"]
func pathSegments(r *http.Request, prefix string) []string {
	trimmed := strings.TrimPrefix(r.URL.Path, prefix)
	trimmed = strings.Trim(trimmed, "/")
	if trimmed == "" {
		return nil
	}
	return strings.Split(trimmed, "/")
}
