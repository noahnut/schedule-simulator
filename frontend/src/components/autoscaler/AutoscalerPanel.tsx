import React, { useState, useEffect } from "react";
import type { AutoscalerConfig, AutoscalerMode, NodeGroup, InstanceType } from "../../types";
import { setAutoscalerConfig } from "../../api";
import { useCluster } from "../../context/ClusterContext";

const EMPTY_CONFIG: AutoscalerConfig = {
  mode: "off",
  nodeGroups: [],
  instanceTypes: [],
  scaleDown: false,
};

// ── tiny inline editors ───────────────────────────────────────────────────────

function NodeGroupEditor({ groups, onChange }: { groups: NodeGroup[]; onChange: (g: NodeGroup[]) => void }) {
  function add() {
    onChange([...groups, { name: `ng-${groups.length + 1}`, cpu: 4000, memory: 8192, minNodes: 0, maxNodes: 5, labels: {}, taints: [] }]);
  }
  function remove(i: number) { onChange(groups.filter((_, idx) => idx !== i)); }
  function update(i: number, field: keyof NodeGroup, val: string | number) {
    onChange(groups.map((g, idx) => idx === i ? { ...g, [field]: val } : g));
  }

  return (
    <div>
      <div style={subLabel}>Node Groups</div>
      {groups.map((g, i) => (
        <div key={i} style={groupCard}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
            <input style={{ ...inputStyle, flex: 1 }} placeholder="name" value={g.name} onChange={(e) => update(i, "name", e.target.value)} />
            <button onClick={() => remove(i)} style={rmBtn}>×</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 6 }}>
            <div>
              <div style={fieldLabel}>CPU (m)</div>
              <input style={inputStyle} type="number" value={g.cpu} onChange={(e) => update(i, "cpu", parseInt(e.target.value) || 0)} />
            </div>
            <div>
              <div style={fieldLabel}>Mem (MiB)</div>
              <input style={inputStyle} type="number" value={g.memory} onChange={(e) => update(i, "memory", parseInt(e.target.value) || 0)} />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <div>
              <div style={fieldLabel}>Min Nodes</div>
              <input style={inputStyle} type="number" min={0} value={g.minNodes} onChange={(e) => update(i, "minNodes", parseInt(e.target.value) || 0)} />
            </div>
            <div>
              <div style={fieldLabel}>Max Nodes <span style={{ color: "#334155" }}>(0 = ∞)</span></div>
              <input style={inputStyle} type="number" min={0} value={g.maxNodes} onChange={(e) => update(i, "maxNodes", parseInt(e.target.value) || 0)} />
            </div>
          </div>
        </div>
      ))}
      <button onClick={add} style={addBtn}>+ Add Node Group</button>
    </div>
  );
}

function InstanceTypeEditor({ types, onChange }: { types: InstanceType[]; onChange: (t: InstanceType[]) => void }) {
  // Preset instance types for quick setup
  const PRESETS: InstanceType[] = [
    { name: "small",   cpu: 2000,  memory: 4096  },
    { name: "medium",  cpu: 4000,  memory: 8192  },
    { name: "large",   cpu: 8000,  memory: 16384 },
    { name: "xlarge",  cpu: 16000, memory: 32768 },
  ];

  function add() {
    onChange([...types, { name: `type-${types.length + 1}`, cpu: 4000, memory: 8192 }]);
  }
  function addPreset(p: InstanceType) {
    if (!types.find((t) => t.name === p.name)) onChange([...types, { ...p }]);
  }
  function remove(i: number) { onChange(types.filter((_, idx) => idx !== i)); }
  function update(i: number, field: keyof InstanceType, val: string | number) {
    onChange(types.map((t, idx) => idx === i ? { ...t, [field]: val } : t));
  }

  return (
    <div>
      <div style={subLabel}>Instance Types</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 8 }}>
        {PRESETS.map((p) => (
          <button
            key={p.name}
            onClick={() => addPreset(p)}
            style={{ ...addBtn, padding: "2px 8px", fontSize: 10 }}
            title={`${p.cpu}m / ${p.memory}MiB`}
          >
            + {p.name}
          </button>
        ))}
      </div>
      {types.map((t, i) => (
        <div key={i} style={groupCard}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
            <input style={{ ...inputStyle, flex: 1 }} placeholder="name" value={t.name} onChange={(e) => update(i, "name", e.target.value)} />
            <button onClick={() => remove(i)} style={rmBtn}>×</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <div>
              <div style={fieldLabel}>CPU (m)</div>
              <input style={inputStyle} type="number" value={t.cpu} onChange={(e) => update(i, "cpu", parseInt(e.target.value) || 0)} />
            </div>
            <div>
              <div style={fieldLabel}>Mem (MiB)</div>
              <input style={inputStyle} type="number" value={t.memory} onChange={(e) => update(i, "memory", parseInt(e.target.value) || 0)} />
            </div>
          </div>
        </div>
      ))}
      <button onClick={add} style={addBtn}>+ Add Instance Type</button>
    </div>
  );
}

// ── main panel ────────────────────────────────────────────────────────────────

export function AutoscalerPanel() {
  const { state, refresh } = useCluster();
  const [cfg, setCfg] = useState<AutoscalerConfig>(EMPTY_CONFIG);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync from server state on mount / when state changes (only if not mid-edit)
  useEffect(() => {
    if (state?.autoscalerConfig) {
      setCfg({
        mode: state.autoscalerConfig.mode || "off",
        nodeGroups: state.autoscalerConfig.nodeGroups ?? [],
        instanceTypes: state.autoscalerConfig.instanceTypes ?? [],
        scaleDown: state.autoscalerConfig.scaleDown ?? false,
      });
    }
  }, [state?.autoscalerConfig?.mode]);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await setAutoscalerConfig(cfg);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  const failedCount = state?.pods.filter((p) => p.phase === "Failed").length ?? 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={sectionTitle}>Autoscaler</div>

      {/* Status indicator */}
      {cfg.mode !== "off" && (
        <div style={statusBar(failedCount > 0)}>
          {failedCount > 0
            ? `${failedCount} pod${failedCount > 1 ? "s" : ""} pending — autoscaler will provision a node`
            : "Active · no pending pods"}
        </div>
      )}

      {/* Mode selector */}
      <div>
        <div style={subLabel}>Mode</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {([
            { id: "off",                label: "Off",                desc: "No automatic scaling" },
            { id: "cluster-autoscaler", label: "Cluster Autoscaler", desc: "Scale from predefined node groups" },
            { id: "karpenter",          label: "Karpenter",          desc: "Provision right-sized nodes from instance types" },
          ] as { id: AutoscalerMode; label: string; desc: string }[]).map((m) => (
            <label key={m.id} style={modeCard(cfg.mode === m.id)} onClick={() => setCfg((c) => ({ ...c, mode: m.id }))}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="radio" checked={cfg.mode === m.id} onChange={() => setCfg((c) => ({ ...c, mode: m.id }))} />
                <div>
                  <div style={{ color: cfg.mode === m.id ? "#f1f5f9" : "#94a3b8", fontSize: 13, fontWeight: 500 }}>{m.label}</div>
                  <div style={{ color: "#475569", fontSize: 11 }}>{m.desc}</div>
                </div>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* CA: node groups */}
      {cfg.mode === "cluster-autoscaler" && (
        <NodeGroupEditor
          groups={cfg.nodeGroups}
          onChange={(g) => setCfg((c) => ({ ...c, nodeGroups: g }))}
        />
      )}

      {/* Karpenter: instance types */}
      {cfg.mode === "karpenter" && (
        <InstanceTypeEditor
          types={cfg.instanceTypes}
          onChange={(t) => setCfg((c) => ({ ...c, instanceTypes: t }))}
        />
      )}

      {/* Scale-down */}
      {cfg.mode !== "off" && (
        <div>
          <div style={subLabel}>Scale Down</div>
          <label style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#94a3b8" }}>
            <input
              type="checkbox"
              checked={cfg.scaleDown}
              onChange={(e) => setCfg((c) => ({ ...c, scaleDown: e.target.checked }))}
            />
            Remove empty nodes automatically
          </label>
          <div style={{ fontSize: 11, color: "#334155", marginTop: 4 }}>
            Nodes with no running pods will be deleted.
          </div>
        </div>
      )}

      {error && <div style={{ color: "#ef4444", fontSize: 12 }}>{error}</div>}

      <button onClick={save} disabled={saving} style={saveBtn}>
        {saving ? "Saving…" : "Apply"}
      </button>
    </div>
  );
}

// ── styles ────────────────────────────────────────────────────────────────────

const sectionTitle: React.CSSProperties = {
  fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1,
};
const subLabel: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, color: "#475569", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6,
};
const fieldLabel: React.CSSProperties = { fontSize: 10, color: "#475569", marginBottom: 3 };
const inputStyle: React.CSSProperties = {
  width: "100%", background: "#1e293b", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "5px 8px", fontSize: 12, boxSizing: "border-box",
};
const groupCard: React.CSSProperties = {
  background: "#0a0f1e", border: "1px solid #1e293b", borderRadius: 6, padding: "8px 10px", marginBottom: 6,
};
const addBtn: React.CSSProperties = {
  background: "none", border: "1px dashed #334155", color: "#64748b",
  borderRadius: 4, padding: "4px 10px", fontSize: 11, cursor: "pointer",
};
const rmBtn: React.CSSProperties = {
  background: "none", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 16, marginLeft: 6,
};
const saveBtn: React.CSSProperties = {
  background: "#3b82f6", color: "#fff", border: "none", borderRadius: 4,
  padding: "8px", cursor: "pointer", fontSize: 13, width: "100%",
};
function modeCard(active: boolean): React.CSSProperties {
  return {
    display: "block", cursor: "pointer", background: active ? "#0f172a" : "transparent",
    border: `1px solid ${active ? "#334155" : "#1e293b"}`, borderRadius: 6,
    padding: "8px 10px",
  };
}
function statusBar(urgent: boolean): React.CSSProperties {
  return {
    background: urgent ? "#422006" : "#052e16",
    border: `1px solid ${urgent ? "#92400e" : "#166534"}`,
    borderRadius: 6, padding: "6px 10px",
    fontSize: 12, color: urgent ? "#fbbf24" : "#4ade80",
  };
}
