import React, { useState } from "react";
import type { Pod, ScheduleTrace, PluginScoreResult } from "../../types";
import { useCluster } from "../../context/ClusterContext";

interface NodeInfo {
  passed: boolean;
  failReasons: string[];
  score?: number;
  pluginScores?: PluginScoreResult[];
}

function buildNodeMap(trace: ScheduleTrace): Map<string, NodeInfo> {
  const map = new Map<string, NodeInfo>();

  for (const f of trace.filteredNodes ?? []) {
    if (!map.has(f.nodeId)) map.set(f.nodeId, { passed: true, failReasons: [] });
    const info = map.get(f.nodeId)!;
    if (!f.passed) {
      info.passed = false;
      if (f.reason) info.failReasons.push(f.reason);
    }
  }

  for (const s of trace.scoredNodes ?? []) {
    if (!map.has(s.nodeId)) map.set(s.nodeId, { passed: true, failReasons: [] });
    const info = map.get(s.nodeId)!;
    info.score = s.score;
    info.pluginScores = s.pluginScores;
  }

  return map;
}

function NodeRow({ nodeId, info, isWinner }: { nodeId: string; info: NodeInfo; isWinner: boolean }) {
  const [open, setOpen] = useState(isWinner); // winner starts expanded

  const nameColor = isWinner ? "#22c55e" : info.passed ? "#94a3b8" : "#ef4444";

  return (
    <div style={{ marginBottom: 6 }}>
      {/* Node summary row */}
      <div
        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: info.passed ? "pointer" : "default" }}
        onClick={() => info.passed && setOpen((o) => !o)}
      >
        <span style={{ fontSize: 12, color: nameColor }}>
          {info.passed ? "✓" : "✗"} {nodeId}
          {isWinner && <span style={{ fontSize: 10, color: "#22c55e", marginLeft: 4 }}>← selected</span>}
        </span>
        <span style={{ fontSize: 12, color: isWinner ? "#22c55e" : "#64748b" }}>
          {info.passed && info.score !== undefined ? info.score.toFixed(1) : "—"}
          {info.passed && info.pluginScores && (
            <span style={{ fontSize: 10, color: "#334155", marginLeft: 4 }}>{open ? "▲" : "▼"}</span>
          )}
        </span>
      </div>

      {/* Filter fail reasons */}
      {!info.passed && info.failReasons.length > 0 && (
        <div style={{ marginLeft: 16, marginTop: 2 }}>
          {info.failReasons.map((r, i) => (
            <div key={i} style={{ fontSize: 11, color: "#64748b" }}>{r}</div>
          ))}
        </div>
      )}

      {/* Per-plugin score breakdown */}
      {info.passed && open && info.pluginScores && info.pluginScores.length > 0 && (
        <div style={pluginTable}>
          <div style={pluginHeader}>
            <span>Plugin</span>
            <span style={{ textAlign: "right" }}>Score</span>
            <span style={{ textAlign: "right" }}>Wt</span>
          </div>
          {info.pluginScores.map((p) => (
            <div key={p.plugin} style={pluginRow}>
              <span style={{ color: "#64748b" }}>{p.plugin}</span>
              <span style={{ textAlign: "right", color: p.rawScore >= 70 ? "#22c55e" : p.rawScore >= 40 ? "#f59e0b" : "#ef4444" }}>
                {p.rawScore.toFixed(1)}
              </span>
              <span style={{ textAlign: "right", color: "#475569" }}>×{p.weight}</span>
            </div>
          ))}
          <div style={pluginDivider} />
          <div style={{ ...pluginRow, fontWeight: 600 }}>
            <span style={{ color: "#94a3b8" }}>Normalized total</span>
            <span style={{ textAlign: "right", color: "#f1f5f9", gridColumn: "2 / 4" }}>{info.score!.toFixed(1)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function PodTrace({ pod, expanded, onToggle }: { pod: Pod; expanded: boolean; onToggle: () => void }) {
  const trace = pod.scheduleTrace!;
  const nodeMap = buildNodeMap(trace);

  const entries = [...nodeMap.entries()].sort(([, a], [, b]) => {
    if (a.passed !== b.passed) return a.passed ? -1 : 1;
    return (b.score ?? 0) - (a.score ?? 0);
  });

  return (
    <div style={traceCard}>
      <button onClick={onToggle} style={traceHeader}>
        <div style={{ textAlign: "left" }}>
          <span style={{ color: "#f1f5f9", fontSize: 12, fontWeight: 500 }}>{pod.name}</span>
          <span style={{ color: "#475569", fontSize: 11, marginLeft: 6 }}>{pod.namespace}</span>
        </div>
        <span style={{ fontSize: 11, color: trace.selectedNode ? "#22c55e" : "#ef4444", flexShrink: 0 }}>
          {trace.selectedNode ? `→ ${trace.selectedNode}` : "✗ unschedulable"}
        </span>
      </button>

      {expanded && (
        <div style={{ marginTop: 8 }}>
          {trace.failReason && (
            <div style={{ fontSize: 11, color: "#f87171", marginBottom: 6 }}>{trace.failReason}</div>
          )}
          {entries.map(([nodeId, info]) => (
            <NodeRow key={nodeId} nodeId={nodeId} info={info} isWinner={nodeId === trace.selectedNode} />
          ))}
        </div>
      )}
    </div>
  );
}

export function SchedulePanel() {
  const { state } = useCluster();
  const [expanded, setExpanded] = useState<string | null>(null);

  const pods = [...(state?.pods ?? [])]
    .filter((p) => !!p.scheduleTrace)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div>
      <div style={sectionTitle}>Schedule History</div>
      <p style={hint}>Click a pod to expand. Click a node row to see per-plugin scores.</p>
      {pods.length === 0 && (
        <div style={{ color: "#334155", fontSize: 12, textAlign: "center", padding: "12px 0" }}>
          No scheduled pods yet
        </div>
      )}
      {pods.map((pod) => (
        <PodTrace
          key={pod.id}
          pod={pod}
          expanded={expanded === pod.id}
          onToggle={() => setExpanded(expanded === pod.id ? null : pod.id)}
        />
      ))}
    </div>
  );
}

const sectionTitle: React.CSSProperties = {
  fontSize: 12, fontWeight: 600, color: "#94a3b8",
  textTransform: "uppercase", letterSpacing: 1, marginBottom: 6,
};
const hint: React.CSSProperties = {
  fontSize: 11, color: "#475569", margin: "0 0 10px", lineHeight: 1.5,
};
const traceCard: React.CSSProperties = {
  background: "#0f172a", border: "1px solid #1e293b",
  borderRadius: 6, padding: "8px 10px", marginBottom: 6,
};
const traceHeader: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  width: "100%", background: "none", border: "none", cursor: "pointer",
  padding: 0, gap: 8,
};
const pluginTable: React.CSSProperties = {
  marginTop: 4, marginLeft: 16,
  background: "#020617", borderRadius: 4,
  padding: "6px 8px",
};
const pluginHeader: React.CSSProperties = {
  display: "grid", gridTemplateColumns: "1fr auto auto", gap: "0 12px",
  fontSize: 10, color: "#334155", textTransform: "uppercase",
  letterSpacing: 0.5, marginBottom: 4,
};
const pluginRow: React.CSSProperties = {
  display: "grid", gridTemplateColumns: "1fr auto auto", gap: "0 12px",
  fontSize: 11, marginBottom: 3,
};
const pluginDivider: React.CSSProperties = {
  borderTop: "1px solid #1e293b", margin: "4px 0",
};
