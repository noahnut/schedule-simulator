import React, { useState } from "react";
import type { Pod, FilterResult, ScoreResult } from "../../types";
import { simulatePod } from "../../api";
import { useCluster } from "../../context/ClusterContext";

interface Props {
  pod: Pod;
  onClose: () => void;
}

type SimMode = "off" | "fixed" | "random";

// ── per-node scheduling card ──────────────────────────────────────────────────

interface NodeCardProps {
  nodeId: string;
  filters: FilterResult[];
  score: ScoreResult | undefined;
  isSelected: boolean;
  defaultOpen: boolean;
}

function NodeScheduleCard({ nodeId, filters, score, isSelected, defaultOpen }: NodeCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const passed = filters.every((f) => f.passed);

  const borderColor = isSelected ? "#22c55e" : passed ? "#1e293b" : "#450a0a";
  const nameColor   = isSelected ? "#22c55e" : passed ? "#94a3b8" : "#ef4444";

  return (
    <div style={{ border: `1px solid ${borderColor}`, borderRadius: 6, marginBottom: 8, overflow: "hidden" }}>
      {/* Header row */}
      <button
        onClick={() => setOpen((o) => !o)}
        style={nodeCardHeader}
      >
        <span style={{ fontSize: 12, fontWeight: 500, color: nameColor }}>
          {passed ? "✓" : "✗"} {nodeId}
          {isSelected && <span style={{ fontSize: 10, color: "#22c55e", marginLeft: 6 }}>selected</span>}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {passed && score !== undefined && (
            <span style={{ fontSize: 13, fontWeight: 600, color: isSelected ? "#22c55e" : "#f1f5f9" }}>
              {score.score.toFixed(1)}
            </span>
          )}
          <span style={{ fontSize: 10, color: "#334155" }}>{open ? "▲" : "▼"}</span>
        </span>
      </button>

      {open && (
        <div style={{ padding: "8px 12px 10px", background: "#060d1a" }}>
          {/* Filter results */}
          <div style={subTitle}>Filters</div>
          {filters.map((f, i) => (
            <div key={i} style={{ display: "flex", gap: 8, fontSize: 12, marginBottom: 3, alignItems: "flex-start" }}>
              <span style={{ color: f.passed ? "#22c55e" : "#ef4444", width: 12, flexShrink: 0 }}>
                {f.passed ? "✓" : "✗"}
              </span>
              <span style={{ color: "#64748b", flex: 1 }}>{f.plugin}</span>
              {!f.passed && (
                <span style={{ color: "#f87171", fontSize: 11, textAlign: "right", maxWidth: 160 }}>{f.reason}</span>
              )}
            </div>
          ))}

          {/* Score breakdown — only for feasible nodes */}
          {passed && score?.pluginScores && score.pluginScores.length > 0 && (
            <>
              <div style={{ ...subTitle, marginTop: 10 }}>Scores</div>
              <div style={scoreGrid}>
                <span style={scoreGridHead}>Plugin</span>
                <span style={{ ...scoreGridHead, textAlign: "right" }}>Score</span>
                <span style={{ ...scoreGridHead, textAlign: "right" }}>Wt</span>
              </div>
              {score.pluginScores.map((p) => (
                <div key={p.plugin} style={scoreGrid}>
                  <span style={{ fontSize: 12, color: "#64748b" }}>{p.plugin}</span>
                  <span style={{
                    fontSize: 12, textAlign: "right",
                    color: p.rawScore >= 70 ? "#22c55e" : p.rawScore >= 35 ? "#f59e0b" : "#ef4444",
                  }}>
                    {p.rawScore.toFixed(1)}
                  </span>
                  <span style={{ fontSize: 12, textAlign: "right", color: "#475569" }}>×{p.weight}</span>
                </div>
              ))}
              <div style={{ borderTop: "1px solid #1e293b", margin: "6px 0 4px" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
                <span style={{ color: "#475569" }}>Total (normalized)</span>
                <span style={{ fontWeight: 600, color: isSelected ? "#22c55e" : "#f1f5f9" }}>
                  {score.score.toFixed(1)}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ── main drawer ───────────────────────────────────────────────────────────────

export function PodDetail({ pod, onClose }: Props) {
  const { refresh } = useCluster();
  const trace = pod.scheduleTrace;

  const [simMode, setSimMode] = useState<SimMode>((pod.usageMode as SimMode) ?? "off");
  const [simCpu, setSimCpu] = useState(String(pod.targetCpu ?? ""));
  const [simMem, setSimMem] = useState(String(pod.targetMem ?? ""));
  const [simError, setSimError] = useState<string | null>(null);

  async function handleSimulate() {
    setSimError(null);
    const mode = simMode === "off" ? "" : simMode;
    try {
      await simulatePod(pod.id, {
        mode,
        targetCpu: simMode !== "off" ? parseInt(simCpu) || 0 : 0,
        targetMem: simMode !== "off" ? parseInt(simMem) || 0 : 0,
      });
      refresh();
    } catch (e) {
      setSimError(e instanceof Error ? e.message : "Failed");
    }
  }

  // Build per-node data structures from the trace
  const filtersByNode = new Map<string, FilterResult[]>();
  for (const f of trace?.filteredNodes ?? []) {
    if (!filtersByNode.has(f.nodeId)) filtersByNode.set(f.nodeId, []);
    filtersByNode.get(f.nodeId)!.push(f);
  }
  const scoreByNode = new Map<string, ScoreResult>();
  for (const s of trace?.scoredNodes ?? []) {
    scoreByNode.set(s.nodeId, s);
  }

  // Sort: selected first, then other feasible (by score desc), then filtered-out
  const allNodeIds = [...filtersByNode.keys()];
  const sortedNodeIds = allNodeIds.sort((a, b) => {
    if (a === trace?.selectedNode) return -1;
    if (b === trace?.selectedNode) return 1;
    const aScore = scoreByNode.get(a)?.score ?? -1;
    const bScore = scoreByNode.get(b)?.score ?? -1;
    if (aScore !== bScore) return bScore - aScore;
    return a.localeCompare(b);
  });

  return (
    <div style={drawerStyle}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <div style={{ color: "#f1f5f9", fontWeight: 600 }}>{pod.name}</div>
          <div style={{ color: "#64748b", fontSize: 12 }}>{pod.namespace} · {pod.phase}</div>
        </div>
        <button onClick={onClose} style={closeBtnStyle}>×</button>
      </div>

      {/* Resources */}
      <section style={section}>
        <div style={sectionTitle}>Resources</div>
        <div style={kvRow}><span>CPU req</span><span>{pod.resources.requests.cpu}m</span></div>
        <div style={kvRow}><span>CPU lim</span><span>{pod.resources.limits.cpu}m</span></div>
        <div style={kvRow}><span>Mem req</span><span>{pod.resources.requests.memory} MiB</span></div>
        <div style={kvRow}><span>Mem lim</span><span>{pod.resources.limits.memory} MiB</span></div>
        {pod.usageMode && (
          <>
            <div style={{ ...kvRow, marginTop: 4 }}>
              <span style={{ color: "#f59e0b" }}>CPU actual</span>
              <span style={{ color: "#f59e0b" }}>{pod.actualCpu}m</span>
            </div>
            <div style={kvRow}>
              <span style={{ color: "#f59e0b" }}>Mem actual</span>
              <span style={{ color: "#f59e0b" }}>{pod.actualMem} MiB</span>
            </div>
          </>
        )}
        {pod.nodeId && (
          <div style={{ ...kvRow, marginTop: 4 }}>
            <span>Node</span><span style={{ color: "#22c55e" }}>{pod.nodeId}</span>
          </div>
        )}
        {pod.ownerRef && (
          <div style={kvRow}>
            <span>Owned by</span>
            <span style={{ color: "#7dd3fc" }}>{pod.ownerRef.kind}/{pod.ownerRef.name}</span>
          </div>
        )}
      </section>

      {/* Simulate usage */}
      {pod.phase === "Running" && (
        <section style={section}>
          <div style={sectionTitle}>Simulate Usage</div>
          <div style={{ display: "flex", gap: 12, marginBottom: 8 }}>
            {(["off", "fixed", "random"] as SimMode[]).map((m) => (
              <label key={m} style={{ cursor: "pointer", fontSize: 12, color: simMode === m ? "#f1f5f9" : "#64748b", display: "flex", alignItems: "center", gap: 4 }}>
                <input type="radio" value={m} checked={simMode === m} onChange={() => setSimMode(m)} />
                {m}
              </label>
            ))}
          </div>
          {simMode !== "off" && (
            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <input style={inputStyle} placeholder={simMode === "random" ? "max cpu (m)" : "cpu (m)"} type="number" value={simCpu} onChange={(e) => setSimCpu(e.target.value)} />
              <input style={inputStyle} placeholder={simMode === "random" ? "max mem (Mi)" : "mem (Mi)"} type="number" value={simMem} onChange={(e) => setSimMem(e.target.value)} />
            </div>
          )}
          <button onClick={handleSimulate} style={applyBtnStyle}>Apply</button>
          {simError && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{simError}</div>}
        </section>
      )}

      {/* Scheduling trace */}
      {trace && (
        <section style={section}>
          <div style={sectionTitle}>Scheduling</div>

          {trace.failReason && (
            <div style={{ background: "#450a0a", border: "1px solid #7f1d1d", borderRadius: 6, padding: 10, marginBottom: 10, color: "#fca5a5", fontSize: 13 }}>
              {trace.failReason}
            </div>
          )}

          {sortedNodeIds.map((nodeId, idx) => (
            <NodeScheduleCard
              key={nodeId}
              nodeId={nodeId}
              filters={filtersByNode.get(nodeId) ?? []}
              score={scoreByNode.get(nodeId)}
              isSelected={nodeId === trace.selectedNode}
              defaultOpen={nodeId === trace.selectedNode || (!trace.selectedNode && idx === 0)}
            />
          ))}
        </section>
      )}
    </div>
  );
}

// ── styles ────────────────────────────────────────────────────────────────────

const drawerStyle: React.CSSProperties = {
  position: "fixed", right: 0, top: 0, bottom: 0, width: 380,
  background: "#0f172a", borderLeft: "1px solid #1e293b",
  padding: 20, overflowY: "auto", zIndex: 500,
};
const section: React.CSSProperties = { marginBottom: 20 };
const sectionTitle: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, color: "#475569",
  textTransform: "uppercase", letterSpacing: 1, marginBottom: 8,
};
const kvRow: React.CSSProperties = {
  display: "flex", justifyContent: "space-between",
  fontSize: 13, color: "#94a3b8", marginBottom: 4,
};
const subTitle: React.CSSProperties = {
  fontSize: 10, fontWeight: 600, color: "#334155",
  textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6,
};
const scoreGrid: React.CSSProperties = {
  display: "grid", gridTemplateColumns: "1fr 52px 32px",
  gap: "0 4px", marginBottom: 4,
};
const scoreGridHead: React.CSSProperties = {
  fontSize: 10, color: "#1e3a5f", textTransform: "uppercase",
  letterSpacing: 0.5, marginBottom: 4,
};
const nodeCardHeader: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  width: "100%", background: "none", border: "none", cursor: "pointer",
  padding: "8px 12px", textAlign: "left",
};
const closeBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#94a3b8", fontSize: 20, cursor: "pointer",
};
const inputStyle: React.CSSProperties = {
  flex: 1, background: "#1e293b", border: "1px solid #334155",
  color: "#f1f5f9", borderRadius: 4, padding: "6px 8px", fontSize: 12,
};
const applyBtnStyle: React.CSSProperties = {
  background: "#3b82f6", color: "#fff", border: "none",
  borderRadius: 4, padding: "6px 14px", cursor: "pointer", fontSize: 12,
};
