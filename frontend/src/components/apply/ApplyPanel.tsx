import React, { useState } from "react";
import { applyManifest } from "../../api";
import { useCluster } from "../../context/ClusterContext";

const PLACEHOLDER = `# Supported kinds: Node, Deployment
# Separate multiple resources with ---

apiVersion: v1
kind: Node
metadata:
  name: node-1
  labels:
    zone: us-east-1a
spec:
  capacity:
    cpu: "4000m"   # or integer millicores: 4000
    memory: "8Gi"  # or integer MiB: 8192
  taints:
    - key: gpu
      value: "true"
      effect: NoSchedule
---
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

export function ApplyPanel() {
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
      <p style={hintStyle}>
        Paste kubectl-style YAML. Separate multiple resources with <code style={codeStyle}>---</code>.
      </p>
      <textarea
        value={yaml}
        onChange={(e) => setYaml(e.target.value)}
        placeholder={PLACEHOLDER}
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

const hintStyle: React.CSSProperties = {
  margin: "0 0 8px",
  fontSize: 12,
  color: "#64748b",
  lineHeight: 1.5,
};

const codeStyle: React.CSSProperties = {
  background: "#1e293b",
  borderRadius: 3,
  padding: "0 4px",
  fontFamily: "monospace",
  fontSize: 11,
};

const textareaStyle: React.CSSProperties = {
  flex: 1,
  minHeight: 320,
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
