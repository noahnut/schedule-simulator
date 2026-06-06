import React, { useState } from "react";
import { schedulePod } from "../../api";
import type { Toleration, Affinity } from "../../types";
import { TolerationEditor } from "./TolerationEditor";
import { AffinityEditor } from "./AffinityEditor";
import { useCluster } from "../../context/ClusterContext";

export function PodForm() {
  const { state, refresh } = useCluster();
  const [name, setName] = useState("");
  const [ns, setNs] = useState("default");
  const [cpu, setCpu] = useState("250");
  const [mem, setMem] = useState("256");
  const [appLabel, setAppLabel] = useState("");
  const [tolerations, setTolerations] = useState<Toleration[]>([]);
  const [affinity, setAffinity] = useState<Affinity | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const namespaces = state?.namespaces.map((n) => n.name) ?? ["default"];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const labels: Record<string, string> = {};
      if (appLabel) labels["app"] = appLabel;
      await schedulePod({ name, namespace: ns, cpu: parseInt(cpu), memory: parseInt(mem), labels, tolerations, affinity });
      setName(""); setAppLabel("");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} style={formStyle}>
      <div style={sectionLabel}>Schedule Pod</div>
      <div style={row}>
        <label style={labelStyle}>Name</label>
        <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} placeholder="my-pod" required />
      </div>
      <div style={row}>
        <label style={labelStyle}>Namespace</label>
        <select style={inputStyle} value={ns} onChange={(e) => setNs(e.target.value)}>
          {namespaces.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <div style={row}>
        <label style={labelStyle}>CPU (m)</label>
        <input style={inputStyle} type="number" value={cpu} onChange={(e) => setCpu(e.target.value)} min={1} required />
      </div>
      <div style={row}>
        <label style={labelStyle}>Memory (MiB)</label>
        <input style={inputStyle} type="number" value={mem} onChange={(e) => setMem(e.target.value)} min={1} required />
      </div>
      <div style={row}>
        <label style={labelStyle}>app= label</label>
        <input style={inputStyle} value={appLabel} onChange={(e) => setAppLabel(e.target.value)} placeholder="nginx" />
      </div>
      <TolerationEditor tolerations={tolerations} onChange={setTolerations} />
      <AffinityEditor affinity={affinity} onChange={setAffinity} />
      {error && <div style={errorStyle}>{error}</div>}
      <button type="submit" disabled={loading} style={btnStyle}>
        {loading ? "Scheduling…" : "Schedule Pod"}
      </button>
    </form>
  );
}

const formStyle: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 10 };
const row: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4 };
const sectionLabel: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 };
const labelStyle: React.CSSProperties = { fontSize: 12, color: "#64748b" };
const inputStyle: React.CSSProperties = { background: "#1e293b", border: "1px solid #334155", color: "#f1f5f9", borderRadius: 4, padding: "6px 10px", fontSize: 13 };
const errorStyle: React.CSSProperties = { color: "#ef4444", fontSize: 12 };
const btnStyle: React.CSSProperties = { background: "#8b5cf6", color: "#fff", border: "none", borderRadius: 4, padding: "8px 14px", cursor: "pointer", fontSize: 13 };
