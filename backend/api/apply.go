package api

import (
	"bytes"
	"fmt"
	"io"
	"net/http"
	"schedule-simulator/model"
	"strconv"
	"strings"

	"gopkg.in/yaml.v3"
)

// manifestEnvelope is the top-level structure common to all kubectl-style manifests.
type manifestEnvelope struct {
	APIVersion string    `yaml:"apiVersion"`
	Kind       string    `yaml:"kind"`
	Metadata   applyMeta `yaml:"metadata"`
	Spec       yaml.Node `yaml:"spec"`
}

type applyMeta struct {
	Name      string            `yaml:"name"`
	Namespace string            `yaml:"namespace"`
	Labels    map[string]string `yaml:"labels"`
}

// Node-specific spec
type nodeSpecYAML struct {
	Size     string           `yaml:"size"`
	Count    int              `yaml:"count"`
	Taints   []model.Taint    `yaml:"taints"`
	Capacity nodeCapacityYAML `yaml:"capacity"`
}

// nodeSizePresets maps size names to (CPU millicores, Memory MiB).
var nodeSizePresets = map[string]model.ResourceList{
	"nano":   {CPU: 1000, Memory: 2048},
	"small":  {CPU: 2000, Memory: 4096},
	"medium": {CPU: 4000, Memory: 8192},
	"large":  {CPU: 8000, Memory: 16384},
	"xlarge": {CPU: 16000, Memory: 32768},
}

type nodeCapacityYAML struct {
	CPU    interface{} `yaml:"cpu"`
	Memory interface{} `yaml:"memory"`
}

// Deployment-specific spec
type deploymentSpecYAML struct {
	Replicas int             `yaml:"replicas"`
	Selector selectorYAML    `yaml:"selector"`
	Template podTemplateYAML `yaml:"template"`
}

type selectorYAML struct {
	MatchLabels model.Labels `yaml:"matchLabels"`
}

type podTemplateYAML struct {
	Metadata templateMetaYAML `yaml:"metadata"`
	Spec     podSpecYAML      `yaml:"spec"`
}

type templateMetaYAML struct {
	Labels model.Labels `yaml:"labels"`
}

type podSpecYAML struct {
	Containers  []containerYAML    `yaml:"containers"`
	Tolerations []model.Toleration `yaml:"tolerations"`
	Affinity    *model.Affinity    `yaml:"affinity"`
}

type containerYAML struct {
	Name      string          `yaml:"name"`
	Resources resourceReqYAML `yaml:"resources"`
}

type resourceReqYAML struct {
	Requests resourceListYAML `yaml:"requests"`
	Limits   resourceListYAML `yaml:"limits"`
}

type resourceListYAML struct {
	CPU    interface{} `yaml:"cpu"`
	Memory interface{} `yaml:"memory"`
}

// Namespace-specific spec
type namespaceSpecYAML struct {
	Quota *namespaceQuotaYAML `yaml:"quota"`
}

type namespaceQuotaYAML struct {
	MaxCPU    interface{} `yaml:"maxCpu"`
	MaxMemory interface{} `yaml:"maxMemory"`
	MaxPods   int         `yaml:"maxPods"`
}

type applyResult struct {
	Kind   string      `json:"kind"`
	Name   string      `json:"name"`
	Result interface{} `json:"result"`
}

func (h *Handler) handleApply(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	body, err := io.ReadAll(r.Body)
	if err != nil {
		writeError(w, http.StatusBadRequest, "failed to read body")
		return
	}

	dec := yaml.NewDecoder(bytes.NewReader(body))
	var results []applyResult

	for {
		var env manifestEnvelope
		if decErr := dec.Decode(&env); decErr != nil {
			if decErr == io.EOF {
				break
			}
			writeError(w, http.StatusBadRequest, "invalid YAML: "+decErr.Error())
			return
		}
		if env.Kind == "" {
			continue // skip empty documents (e.g., lone ---)
		}

		switch env.Kind {
		case "Node":
			nodes, applyErr := h.applyNode(&env)
			if applyErr != nil {
				writeError(w, http.StatusUnprocessableEntity,
					fmt.Sprintf("Node %q: %v", env.Metadata.Name, applyErr))
				return
			}
			for _, n := range nodes {
				results = append(results, applyResult{Kind: "Node", Name: n.ID, Result: n})
			}
		case "Deployment":
			dep, applyErr := h.applyDeployment(&env)
			if applyErr != nil {
				writeError(w, http.StatusUnprocessableEntity,
					fmt.Sprintf("Deployment %q: %v", env.Metadata.Name, applyErr))
				return
			}
			results = append(results, applyResult{Kind: "Deployment", Name: dep.Name, Result: dep})
		case "Namespace":
			ns, applyErr := h.applyNamespace(&env)
			if applyErr != nil {
				writeError(w, http.StatusUnprocessableEntity,
					fmt.Sprintf("Namespace %q: %v", env.Metadata.Name, applyErr))
				return
			}
			results = append(results, applyResult{Kind: "Namespace", Name: ns.Name, Result: ns})
		default:
			writeError(w, http.StatusUnprocessableEntity,
				fmt.Sprintf("unsupported kind %q (supported: Node, Deployment, Namespace)", env.Kind))
			return
		}
	}

	writeJSON(w, http.StatusOK, map[string]interface{}{
		"applied": len(results),
		"results": results,
	})
}

func (h *Handler) applyNode(env *manifestEnvelope) ([]*model.Node, error) {
	var spec nodeSpecYAML
	if env.Spec.Kind != 0 {
		if err := env.Spec.Decode(&spec); err != nil {
			return nil, fmt.Errorf("invalid spec: %w", err)
		}
	}

	if env.Metadata.Name == "" {
		return nil, fmt.Errorf("metadata.name is required")
	}

	// Resolve capacity from size preset, then allow explicit values to override.
	var capacity model.ResourceList
	if spec.Size != "" {
		preset, ok := nodeSizePresets[spec.Size]
		if !ok {
			return nil, fmt.Errorf("spec.size %q is not valid (valid: nano, small, medium, large, xlarge)", spec.Size)
		}
		capacity = preset
	}
	if spec.Capacity.CPU != nil {
		cpu, err := parseCPUQuantity(spec.Capacity.CPU)
		if err != nil {
			return nil, fmt.Errorf("spec.capacity.cpu: %w", err)
		}
		if cpu > 0 {
			capacity.CPU = cpu
		}
	}
	if spec.Capacity.Memory != nil {
		mem, err := parseMemoryQuantity(spec.Capacity.Memory)
		if err != nil {
			return nil, fmt.Errorf("spec.capacity.memory: %w", err)
		}
		if mem > 0 {
			capacity.Memory = mem
		}
	}
	if capacity.CPU <= 0 {
		return nil, fmt.Errorf("spec.capacity.cpu must be > 0 (or set spec.size)")
	}
	if capacity.Memory <= 0 {
		return nil, fmt.Errorf("spec.capacity.memory must be > 0 (or set spec.size)")
	}

	baseLabels := model.Labels(env.Metadata.Labels)
	if baseLabels == nil {
		baseLabels = model.Labels{}
	}
	taints := spec.Taints
	if taints == nil {
		taints = []model.Taint{}
	}

	count := spec.Count
	if count <= 0 {
		count = 1
	}

	nodes := make([]*model.Node, 0, count)
	for i := 0; i < count; i++ {
		id := env.Metadata.Name
		if count > 1 {
			id = fmt.Sprintf("%s-%d", env.Metadata.Name, i+1)
		}
		labelsCopy := make(model.Labels, len(baseLabels))
		for k, v := range baseLabels {
			labelsCopy[k] = v
		}
		n := &model.Node{
			ID:       id,
			Labels:   labelsCopy,
			Taints:   taints,
			Capacity: capacity,
		}
		if err := h.store.AddNode(n); err != nil {
			return nil, err
		}
		nodes = append(nodes, n)
	}
	return nodes, nil
}

func (h *Handler) applyDeployment(env *manifestEnvelope) (*model.Deployment, error) {
	var spec deploymentSpecYAML
	if env.Spec.Kind != 0 {
		if err := env.Spec.Decode(&spec); err != nil {
			return nil, fmt.Errorf("invalid spec: %w", err)
		}
	}

	if env.Metadata.Name == "" {
		return nil, fmt.Errorf("metadata.name is required")
	}

	ns := env.Metadata.Namespace
	if ns == "" {
		ns = "default"
	}
	replicas := spec.Replicas
	if replicas <= 0 {
		replicas = 1
	}

	var totalCPUReq, totalMemReq, totalCPULim, totalMemLim int
	for _, c := range spec.Template.Spec.Containers {
		cpuReq, err := parseCPUQuantity(c.Resources.Requests.CPU)
		if err != nil {
			return nil, fmt.Errorf("container %q requests.cpu: %w", c.Name, err)
		}
		memReq, err := parseMemoryQuantity(c.Resources.Requests.Memory)
		if err != nil {
			return nil, fmt.Errorf("container %q requests.memory: %w", c.Name, err)
		}
		cpuLim, err := parseCPUQuantity(c.Resources.Limits.CPU)
		if err != nil {
			return nil, fmt.Errorf("container %q limits.cpu: %w", c.Name, err)
		}
		memLim, err := parseMemoryQuantity(c.Resources.Limits.Memory)
		if err != nil {
			return nil, fmt.Errorf("container %q limits.memory: %w", c.Name, err)
		}
		totalCPUReq += cpuReq
		totalMemReq += memReq
		totalCPULim += cpuLim
		totalMemLim += memLim
	}
	if totalCPULim == 0 {
		totalCPULim = totalCPUReq
	}
	if totalMemLim == 0 {
		totalMemLim = totalMemReq
	}

	templateLabels := spec.Template.Metadata.Labels
	if templateLabels == nil {
		templateLabels = spec.Selector.MatchLabels
	}
	selector := spec.Selector.MatchLabels
	if selector == nil {
		selector = templateLabels
	}

	dep := &model.Deployment{
		Name:      env.Metadata.Name,
		Namespace: ns,
		Replicas:  replicas,
		Selector:  selector,
		Template: model.PodTemplate{
			Labels: templateLabels,
			Resources: model.ResourceRequirements{
				Requests: model.ResourceList{CPU: totalCPUReq, Memory: totalMemReq},
				Limits:   model.ResourceList{CPU: totalCPULim, Memory: totalMemLim},
			},
			Tolerations: spec.Template.Spec.Tolerations,
			Affinity:    spec.Template.Spec.Affinity,
		},
	}
	if err := h.store.AddDeployment(dep); err != nil {
		return nil, err
	}
	return dep, nil
}

func (h *Handler) applyNamespace(env *manifestEnvelope) (*model.Namespace, error) {
	if env.Metadata.Name == "" {
		return nil, fmt.Errorf("metadata.name is required")
	}

	ns := &model.Namespace{
		Name:   env.Metadata.Name,
		Labels: model.Labels(env.Metadata.Labels),
	}
	if ns.Labels == nil {
		ns.Labels = model.Labels{}
	}

	// ignore "already exists" so YAML files are idempotent
	_ = h.store.AddNamespace(ns)

	if env.Spec.Kind != 0 {
		var spec namespaceSpecYAML
		if err := env.Spec.Decode(&spec); err != nil {
			return nil, fmt.Errorf("invalid spec: %w", err)
		}
		if spec.Quota != nil {
			maxCPU, err := parseCPUQuantity(spec.Quota.MaxCPU)
			if err != nil {
				return nil, fmt.Errorf("spec.quota.maxCpu: %w", err)
			}
			maxMem, err := parseMemoryQuantity(spec.Quota.MaxMemory)
			if err != nil {
				return nil, fmt.Errorf("spec.quota.maxMemory: %w", err)
			}
			q := &model.ResourceQuota{MaxCPU: maxCPU, MaxMemory: maxMem, MaxPods: spec.Quota.MaxPods}
			if err := h.store.SetNamespaceQuota(env.Metadata.Name, q); err != nil {
				return nil, err
			}
			ns.Quota = q
		}
	}

	return ns, nil
}

// parseCPUQuantity converts a YAML CPU value to millicores.
// Integer → already millicores (simulator native). String: "500m" → 500, "1" → 1000, "1.5" → 1500.
func parseCPUQuantity(v interface{}) (int, error) {
	switch val := v.(type) {
	case nil:
		return 0, nil
	case int:
		return val, nil
	case int64:
		return int(val), nil
	case float64:
		return int(val * 1000), nil
	case string:
		s := strings.TrimSpace(val)
		if s == "" {
			return 0, nil
		}
		if strings.HasSuffix(s, "m") {
			return strconv.Atoi(strings.TrimSuffix(s, "m"))
		}
		f, err := strconv.ParseFloat(s, 64)
		if err != nil {
			return 0, fmt.Errorf("invalid value %q", val)
		}
		return int(f * 1000), nil
	}
	return 0, fmt.Errorf("unsupported type %T", v)
}

// parseMemoryQuantity converts a YAML memory value to MiB.
// Integer → already MiB (simulator native). String: "256Mi" → 256, "1Gi" → 1024, "256M" → 256.
func parseMemoryQuantity(v interface{}) (int, error) {
	switch val := v.(type) {
	case nil:
		return 0, nil
	case int:
		return val, nil
	case int64:
		return int(val), nil
	case float64:
		return int(val), nil
	case string:
		s := strings.TrimSpace(val)
		if s == "" {
			return 0, nil
		}
		for _, suffix := range []struct {
			s string
			f int
		}{
			{"Gi", 1024}, {"Mi", 1}, {"G", 1024}, {"M", 1},
		} {
			if strings.HasSuffix(s, suffix.s) {
				n, err := strconv.Atoi(strings.TrimSuffix(s, suffix.s))
				if err != nil {
					return 0, fmt.Errorf("invalid value %q", val)
				}
				return n * suffix.f, nil
			}
		}
		n, err := strconv.Atoi(s)
		if err != nil {
			return 0, fmt.Errorf("invalid value %q", val)
		}
		return n, nil
	}
	return 0, fmt.Errorf("unsupported type %T", v)
}
