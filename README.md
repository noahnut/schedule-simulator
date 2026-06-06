# Schedule Simulator

An interactive browser-based simulator for learning how Kubernetes scheduling works. Apply YAML scenarios to a live in-memory cluster, watch pods get placed (or rejected), and click any pod to see exactly which scheduler plugins filtered or scored each node.

## What you can explore

- **Basic scheduling** — pods land on nodes with enough resources
- **Insufficient resources** — pods go `Unschedulable` when no node fits; the filter trace explains why
- **Taints & tolerations** — NoSchedule taints block pods that lack matching tolerations
- **Node selection** — `nodeSelector` constraints restrict which nodes are eligible
- **Namespace resource quotas** — CPU, memory, and pod-count limits per namespace
- **Autoscaling** — Cluster Autoscaler (scale-out on pending pods) and Karpenter (bin-packing instance selection)
- **Scheduler trace** — step-by-step filter → score → select breakdown for every scheduling decision

## Quick start

### Docker (recommended)

```bash
docker compose up
```

Frontend: http://localhost  
Backend API: http://localhost:8081

### Local development

Requires Go 1.21+ and Node 18+.

```bash
make dev
```

Frontend dev server: http://localhost:5173  
Backend API: http://localhost:8080

## How to use

1. **Open the UI** — the cluster starts with 4 nodes and a small nginx deployment already running.
2. **Load a scenario** — paste any YAML from the `scenarios/` folder into the sidebar's YAML panel and click **Apply**. The simulator resets the cluster and applies the new nodes and deployments.
3. **Watch scheduling happen** — pods appear on nodes in real time. Green = Running, red = Failed/Unschedulable.
4. **Inspect a decision** — click any pod to open the **Schedule Trace** panel. It shows every filter plugin result and score for every node, and highlights the selected node.
5. **Switch schedulers** — use the sidebar to toggle between **Least-Requested** (spread pods across nodes) and **Best-Fit** (bin-pack onto the fewest nodes).
6. **Configure autoscaling** — open the Autoscaler tab, choose CA or Karpenter mode, add instance types, and click Apply. Pending pods will trigger node provisioning.

## Scenarios

| File | What it demonstrates |
|------|----------------------|
| `01-basic-scheduling.yaml` | Happy path — pods land on a node with room |
| `02-insufficient-resources.yaml` | Pods go Unschedulable when the node is too small |
| `03-taint-no-schedule.yaml` | NoSchedule taint blocks pods without toleration |
| `04-toleration-override.yaml` | Pod with matching toleration schedules onto tainted node |
| `05-node-selection.yaml` | `nodeSelector` restricts eligible nodes |
| `06-pack-node-full.yaml` | Node fills up; later pods go Unschedulable |
| `07-namespace-quota-cpu.yaml` | CPU quota causes quota-exceeded failure |
| `08-namespace-quota-pods.yaml` | Pod-count quota caps how many pods can schedule |
| `09-autoscaler-ca.yaml` | Cluster Autoscaler adds a node to unblock pending pods |
| `10-autoscaler-karpenter.yaml` | Karpenter picks the smallest instance type that fits all pending pods |
| `11-schedule-trace.yaml` | Three-node setup designed to show filter + score decisions |

## Architecture

```
schedule-simulator/
├── backend/          # Go — in-memory cluster state, scheduler, autoscaler, REST API
│   ├── api/          # HTTP handlers
│   ├── scheduler/    # Filter + Score plugin framework
│   ├── controller/   # Deployment/ReplicaSet reconciliation loop
│   ├── autoscaler/   # CA and Karpenter simulation
│   ├── model/        # Core types (Node, Pod, Deployment, …)
│   └── store/        # Thread-safe in-memory store
├── frontend/         # React + TypeScript — cluster visualisation
└── scenarios/        # Ready-to-use YAML scenario files
```

The backend exposes a REST API; the frontend polls it every 1.5 seconds to render the current cluster state.

## Writing your own scenario

A scenario YAML is a multi-document file with `---` separators. Supported kinds:

```yaml
# Node
apiVersion: v1
kind: Node
metadata:
  name: my-node
  labels:
    zone: us-east-1a
spec:
  capacity:
    cpu: "4"        # cores, or millicores (e.g. 2000m)
    memory: 8Gi     # or plain MiB (e.g. 8192)
  taints:
    - key: dedicated
      value: infra
      effect: NoSchedule
---
# Deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  name: my-app
  namespace: default
spec:
  replicas: 3
  selector:
    matchLabels:
      app: my-app
  template:
    metadata:
      labels:
        app: my-app
    spec:
      nodeSelector:
        zone: us-east-1a       # optional
      tolerations:
        - key: dedicated
          value: infra
          effect: NoSchedule   # optional
      containers:
        - name: app
          resources:
            requests:
              cpu: 500m
              memory: 256Mi
```

Paste the YAML into the UI sidebar and click **Apply** to load it.
