import type { ClusterState, Taint, Toleration, Affinity, PodTemplate, AutoscalerConfig } from "./types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, init);
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export function fetchState(): Promise<ClusterState> {
  return request("/state");
}

export function addNode(params: {
  id: string;
  cpu: number;
  memory: number;
  labels?: Record<string, string>;
  taints?: Taint[];
}) {
  return request("/nodes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function removeNode(id: string) {
  return request(`/nodes/${id}`, { method: "DELETE" });
}

export function updateNode(id: string, params: {
  cpu?: number;
  memory?: number;
  labels?: Record<string, string>;
  taints?: Taint[];
  condition?: "Ready" | "NotReady";
}) {
  return request(`/nodes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function updateNodeTaints(id: string, taints: Taint[]) {
  return request(`/nodes/${id}/taints`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taints }),
  });
}

export function schedulePod(params: {
  name: string;
  namespace: string;
  cpu: number;
  memory: number;
  labels?: Record<string, string>;
  tolerations?: Toleration[];
  affinity?: Affinity;
}) {
  return request("/pods", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function deletePod(id: string) {
  return request(`/pods/${id}`, { method: "DELETE" });
}

export function createDeployment(params: {
  name: string;
  namespace: string;
  replicas: number;
  selector: Record<string, string>;
  template: PodTemplate;
}) {
  return request("/deployments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function scaleDeployment(name: string, namespace: string, replicas: number) {
  return request(`/deployments/${name}/scale?namespace=${namespace}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ replicas }),
  });
}

export function deleteDeployment(name: string, namespace: string) {
  return request(`/deployments/${name}?namespace=${namespace}`, { method: "DELETE" });
}

export function createNamespace(params: { name: string }) {
  return request("/namespaces", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function deleteNamespace(name: string) {
  return request(`/namespaces/${name}`, { method: "DELETE" });
}

export function setNamespaceQuota(
  name: string,
  quota: { maxCpu: number; maxMemory: number; maxPods: number }
) {
  return request(`/namespaces/${name}/quota`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(quota),
  });
}

export function simulatePod(
  id: string,
  params: { mode: "fixed" | "random" | ""; targetCpu: number; targetMem: number }
) {
  return request(`/pods/${id}/simulate`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: params.mode, targetCpu: params.targetCpu, targetMem: params.targetMem }),
  });
}

export function simulateDeployment(
  name: string,
  namespace: string,
  params: { mode: "fixed" | "random" | ""; targetCpu: number; targetMem: number }
) {
  return request(`/deployments/${name}/simulate?namespace=${namespace}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: params.mode, targetCpu: params.targetCpu, targetMem: params.targetMem }),
  });
}

export function applyManifest(yaml: string): Promise<{ applied: number; results: { kind: string; name: string }[] }> {
  return request("/apply", {
    method: "POST",
    headers: { "Content-Type": "application/yaml" },
    body: yaml,
  });
}

export function syncNodePool(params: {
  prefix: string;
  size?: string;
  cpu?: number;
  memory?: number;
  count: number;
  labels?: Record<string, string>;
  taints?: Taint[];
}): Promise<{ prefix: string; count: number; added: number; removed: number }> {
  return request("/nodes/pool", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export function setAutoscalerConfig(cfg: AutoscalerConfig) {
  return request("/autoscaler", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cfg),
  });
}

export function setSchedulerMode(mode: string) {
  return request("/scheduler", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
}
