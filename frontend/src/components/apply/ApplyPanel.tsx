import React, { useState } from "react";
import { applyManifest } from "../../api";
import { useCluster } from "../../context/ClusterContext";

const NODE_PLACEHOLDER = `# Import nodes — use spec.size for quick sizing,
# or set spec.capacity explicitly. Use spec.count to bulk-create.

apiVersion: v1
kind: Node
metadata:
  name: worker
  labels:
    zone: us-east-1a
spec:
  size: medium      # nano | small | medium | large | xlarge
  count: 3          # creates worker-1, worker-2, worker-3
  taints:
    - key: gpu
      value: "true"
      effect: NoSchedule
---
# Or use explicit capacity:
apiVersion: v1
kind: Node
metadata:
  name: big-node
spec:
  capacity:
    cpu: "8"        # cores, or millicores: 8000m
    memory: 32Gi    # or MiB: 32768`;

const DEPLOYMENT_PLACEHOLDER = `# Import deployments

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
      containers:
        - name: app
          resources:
            requests:
              cpu: "500m"
              memory: "256Mi"
            limits:
              cpu: "1000m"
              memory: "512Mi"
      tolerations:
        - key: gpu
          operator: Equal
          value: "true"
          effect: NoSchedule`;

type SubTab = "nodes" | "deployments";

function ApplySection({ placeholder }: { placeholder: string }) {
  const { refresh } = useCluster();
  const [yaml, setYaml] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleApply() {
    if (!yaml.trim()) return;
    setLoading(true);
    setResult(null);
    setError(null);
    try {
      const res = await applyManifest(yaml);
      const names = res.results.map((r) => `${r.kind}/${r.name}`).join(", ");
      setResult(`Applied ${res.applied} resource(s): ${names}`);
      refresh();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <textarea
        value={yaml}
        onChange={(e) => setYaml(e.target.value)}
        placeholder={placeholder}
        style={textareaStyle}
        spellCheck={false}
      />
      <button
        onClick={handleApply}
        disabled={loading || !yaml.trim()}
        style={{ ...btnStyle, opacity: loading || !yaml.trim() ? 0.5 : 1 }}
      >
        {loading ? "Applying..." : "Apply"}
      </button>
      {result && <div style={successStyle}>{result}</div>}
      {error && <div style={errorStyle}>{error}</div>}
    </div>
  );
}

export function ApplyPanel() {
  const [subTab, setSubTab] = useState<SubTab>("nodes");

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={subTabBar}>
        {(["nodes", "deployments"] as SubTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setSubTab(t)}
            style={{ ...subTabBtn, ...(subTab === t ? activeSubTab : {}) }}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>
      <div style={{ flex: 1 }}>
        {subTab === "nodes" && <ApplySection placeholder={NODE_PLACEHOLDER} />}
        {subTab === "deployments" && <ApplySection placeholder={DEPLOYMENT_PLACEHOLDER} />}
      </div>
    </div>
  );
}

const subTabBar: React.CSSProperties = {
  display: "flex", gap: 4, marginBottom: 10,
};
const subTabBtn: React.CSSProperties = {
  background: "none", border: "1px solid #1e293b",
  color: "#475569", fontSize: 12, cursor: "pointer",
  padding: "4px 12px", borderRadius: 4,
};
const activeSubTab: React.CSSProperties = {
  background: "#1e293b", color: "#f1f5f9", borderColor: "#334155",
};
const textareaStyle: React.CSSProperties = {
  flex: 1,
  minHeight: 280,
  width: "100%",
  background: "#020617",
  color: "#e2e8f0",
  border: "1px solid #1e293b",
  borderRadius: 6,
  padding: 10,
  fontFamily: "'Fira Code', 'Cascadia Code', monospace",
  fontSize: 12,
  lineHeight: 1.6,
  resize: "vertical",
  boxSizing: "border-box",
  outline: "none",
};
const btnStyle: React.CSSProperties = {
  marginTop: 10,
  padding: "8px 0",
  width: "100%",
  background: "#3b82f6",
  color: "#fff",
  border: "none",
  borderRadius: 6,
  fontSize: 13,
  fontWeight: 600,
  cursor: "pointer",
};
const successStyle: React.CSSProperties = {
  marginTop: 8,
  fontSize: 12,
  color: "#4ade80",
  wordBreak: "break-word",
};
const errorStyle: React.CSSProperties = {
  marginTop: 8,
  fontSize: 12,
  color: "#f87171",
  wordBreak: "break-word",
};
