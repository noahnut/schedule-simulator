import React, { useState } from "react";
import { addNode } from "../../api";
import type { Taint } from "../../types";
import { TaintEditor } from "./TaintEditor";
import { useCluster } from "../../context/ClusterContext";

export function NodeForm() {
  const { refresh } = useCluster();
  const [id, setId] = useState("");
  const [cpu, setCpu] = useState("4000");
  const [mem, setMem] = useState("8192");
  const [zone, setZone] = useState("");
  const [taints, setTaints] = useState<Taint[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const labels: Record<string, string> = {};
      if (zone) labels["zone"] = zone;
      await addNode({ id, cpu: parseInt(cpu), memory: parseInt(mem), labels, taints });
      setId(""); setZone(""); setTaints([]);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to add node");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} style={formStyle}>
      <div style={sectionLabel}>Add Node</div>
      <div style={row}>
        <label style={labelStyle}>ID</label>
        <input style={inputStyle} value={id} onChange={(e) => setId(e.target.value)} placeholder="node-5" required />
      </div>
      <div style={row}>
        <label style={labelStyle}>CPU (m)</label>
        <input style={inputStyle} type="number" value={cpu} onChange={(e) => setCpu(e.target.value)} min={100} required />
      </div>
      <div style={row}>
        <label style={labelStyle}>Memory (MiB)</label>
        <input style={inputStyle} type="number" value={mem} onChange={(e) => setMem(e.target.value)} min={128} required />
      </div>
      <div style={row}>
        <label style={labelStyle}>Zone</label>
        <input style={inputStyle} value={zone} onChange={(e) => setZone(e.target.value)} placeholder="us-east" />
      </div>
      <TaintEditor taints={taints} onChange={setTaints} />
      {error && <div style={errorStyle}>{error}</div>}
      <button type="submit" disabled={loading} style={btnStyle}>
        {loading ? "Adding…" : "Add Node"}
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
const btnStyle: React.CSSProperties = { background: "#3b82f6", color: "#fff", border: "none", borderRadius: 4, padding: "8px 14px", cursor: "pointer", fontSize: 13 };
