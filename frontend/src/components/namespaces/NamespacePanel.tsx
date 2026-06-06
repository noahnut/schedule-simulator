import React, { useState } from "react";
import { createNamespace, deleteNamespace, setNamespaceQuota } from "../../api";
import { useCluster } from "../../context/ClusterContext";
import { QuotaBar } from "./QuotaBar";

export function NamespacePanel() {
  const { state, refresh } = useCluster();
  const [newNsName, setNewNsName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const namespaces = state?.namespaces ?? [];

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await createNamespace({ name: newNsName });
      setNewNsName("");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleDelete(name: string) {
    try {
      await deleteNamespace(name);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div>
      <div style={sectionTitle}>Namespaces</div>
      {namespaces.map((ns) => (
        <div key={ns.name} style={nsCard}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ color: "#f1f5f9", fontSize: 13, fontWeight: 500 }}>{ns.name}</span>
            <button onClick={() => handleDelete(ns.name)} style={rmBtnStyle}>×</button>
          </div>
          {ns.quota ? (
            <QuotaBar quota={ns.quota} />
          ) : (
            <div style={{ color: "#334155", fontSize: 11, marginTop: 4 }}>no quota</div>
          )}
        </div>
      ))}
      <form onSubmit={handleCreate} style={{ display: "flex", gap: 6, marginTop: 8 }}>
        <input
          style={inputStyle} placeholder="new-namespace"
          value={newNsName} onChange={(e) => setNewNsName(e.target.value)}
          required
        />
        <button type="submit" style={btnStyle}>+</button>
      </form>
      {error && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{error}</div>}
    </div>
  );
}

const sectionTitle: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1, marginBottom: 10 };
const nsCard: React.CSSProperties = { background: "#0f172a", border: "1px solid #1e293b", borderRadius: 6, padding: 10, marginBottom: 8 };
const inputStyle: React.CSSProperties = { flex: 1, background: "#1e293b", border: "1px solid #334155", color: "#f1f5f9", borderRadius: 4, padding: "6px 8px", fontSize: 12 };
const btnStyle: React.CSSProperties = { background: "#1e3a5f", color: "#7dd3fc", border: "none", borderRadius: 4, padding: "6px 12px", cursor: "pointer" };
const rmBtnStyle: React.CSSProperties = { background: "none", border: "none", color: "#475569", cursor: "pointer", fontSize: 16 };
