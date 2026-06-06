import React, { useState } from "react";
import type { Node, Taint } from "../../types";
import { updateNode } from "../../api";
import { useCluster } from "../../context/ClusterContext";
import { TaintEditor } from "./TaintEditor";

interface Props {
  node: Node;
  onClose: () => void;
}

type LabelEntry = { key: string; value: string };

function labelsToEntries(labels: Record<string, string>): LabelEntry[] {
  return Object.entries(labels)
    .filter(([k]) => k !== "kubernetes.io/hostname")
    .map(([key, value]) => ({ key, value }));
}

function entriesToLabels(entries: LabelEntry[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { key, value } of entries) {
    if (key.trim()) out[key.trim()] = value;
  }
  return out;
}

export function NodeEditor({ node, onClose }: Props) {
  const { refresh } = useCluster();
  const [cpu, setCpu] = useState(String(node.capacity.cpu));
  const [mem, setMem] = useState(String(node.capacity.memory));
  const [condition, setCondition] = useState(node.condition);
  const [labels, setLabels] = useState<LabelEntry[]>(labelsToEntries(node.labels));
  const [taints, setTaints] = useState<Taint[]>(node.taints ?? []);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function addLabel() {
    setLabels((prev) => [...prev, { key: "", value: "" }]);
  }
  function removeLabel(i: number) {
    setLabels((prev) => prev.filter((_, idx) => idx !== i));
  }
  function updateLabel(i: number, field: "key" | "value", val: string) {
    setLabels((prev) => prev.map((e, idx) => (idx === i ? { ...e, [field]: val } : e)));
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      await updateNode(node.id, {
        cpu: parseInt(cpu),
        memory: parseInt(mem),
        labels: entriesToLabels(labels),
        taints,
        condition,
      });
      refresh();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={drawerStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <div style={{ color: "#f1f5f9", fontWeight: 600, fontSize: 15 }}>{node.id}</div>
          <div style={{ color: "#475569", fontSize: 12 }}>Edit node</div>
        </div>
        <button onClick={onClose} style={closeBtnStyle}>×</button>
      </div>

      {/* Capacity */}
      <section style={section}>
        <div style={sectionTitle}>Capacity</div>
        <div style={row}>
          <label style={labelStyle}>CPU (m)</label>
          <input style={inputStyle} type="number" min={100} value={cpu} onChange={(e) => setCpu(e.target.value)} />
        </div>
        <div style={row}>
          <label style={labelStyle}>Memory (MiB)</label>
          <input style={inputStyle} type="number" min={128} value={mem} onChange={(e) => setMem(e.target.value)} />
        </div>
      </section>

      {/* Condition */}
      <section style={section}>
        <div style={sectionTitle}>Condition</div>
        <div style={{ display: "flex", gap: 16 }}>
          {(["Ready", "NotReady"] as const).map((c) => (
            <label key={c} style={{ cursor: "pointer", fontSize: 13, color: condition === c ? "#f1f5f9" : "#64748b", display: "flex", alignItems: "center", gap: 6 }}>
              <input type="radio" checked={condition === c} onChange={() => setCondition(c)} />
              {c}
            </label>
          ))}
        </div>
      </section>

      {/* Labels */}
      <section style={section}>
        <div style={sectionTitle}>Labels</div>
        <div style={{ fontSize: 11, color: "#334155", marginBottom: 6 }}>
          kubernetes.io/hostname={node.id} (auto)
        </div>
        {labels.map((e, i) => (
          <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6, alignItems: "center" }}>
            <input
              style={{ ...inputStyle, flex: 1 }}
              placeholder="key"
              value={e.key}
              onChange={(ev) => updateLabel(i, "key", ev.target.value)}
            />
            <span style={{ color: "#475569" }}>=</span>
            <input
              style={{ ...inputStyle, flex: 1 }}
              placeholder="value"
              value={e.value}
              onChange={(ev) => updateLabel(i, "value", ev.target.value)}
            />
            <button onClick={() => removeLabel(i)} style={rmBtnStyle}>×</button>
          </div>
        ))}
        <button onClick={addLabel} style={addBtnStyle}>+ Add Label</button>
      </section>

      {/* Taints */}
      <section style={section}>
        <div style={sectionTitle}>Taints</div>
        <TaintEditor taints={taints} onChange={setTaints} />
      </section>

      {error && <div style={{ color: "#ef4444", fontSize: 12, marginBottom: 10 }}>{error}</div>}

      <button onClick={handleSave} disabled={saving} style={saveBtnStyle}>
        {saving ? "Saving…" : "Save"}
      </button>
    </div>
  );
}

const drawerStyle: React.CSSProperties = {
  position: "fixed", right: 0, top: 0, bottom: 0, width: 360,
  background: "#0f172a", borderLeft: "1px solid #1e293b",
  padding: 20, overflowY: "auto", zIndex: 500,
};
const section: React.CSSProperties = { marginBottom: 20 };
const sectionTitle: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, color: "#475569",
  textTransform: "uppercase", letterSpacing: 1, marginBottom: 8,
};
const row: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, marginBottom: 8 };
const labelStyle: React.CSSProperties = { fontSize: 12, color: "#64748b" };
const inputStyle: React.CSSProperties = {
  background: "#1e293b", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "6px 10px", fontSize: 13,
};
const closeBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#94a3b8", fontSize: 20, cursor: "pointer",
};
const rmBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 16,
};
const addBtnStyle: React.CSSProperties = {
  background: "none", border: "1px dashed #334155", color: "#64748b",
  borderRadius: 4, padding: "4px 10px", fontSize: 12, cursor: "pointer",
};
const saveBtnStyle: React.CSSProperties = {
  background: "#3b82f6", color: "#fff", border: "none",
  borderRadius: 4, padding: "8px 14px", cursor: "pointer", fontSize: 13, width: "100%",
};
