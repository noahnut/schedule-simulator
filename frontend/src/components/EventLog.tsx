import React, { useEffect, useRef, useState } from "react";
import { useCluster } from "../context/ClusterContext";

const levelColor: Record<string, string> = {
  info: "#22c55e",
  warn: "#f59e0b",
  error: "#ef4444",
};

export function EventLog() {
  const { state } = useCluster();
  const [collapsed, setCollapsed] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const events = [...(state?.events ?? [])].reverse();

  useEffect(() => {
    if (!collapsed) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [events.length, collapsed]);

  return (
    <div style={{ ...logContainer, height: collapsed ? 36 : 180 }}>
      <div
        style={headerStyle}
        onClick={() => setCollapsed((c) => !c)}
      >
        <span style={{ color: "#94a3b8", fontSize: 12, fontWeight: 600 }}>
          Event Log ({state?.events.length ?? 0})
        </span>
        <span style={{ color: "#475569", fontSize: 12 }}>{collapsed ? "▲" : "▼"}</span>
      </div>
      {!collapsed && (
        <div style={listStyle}>
          {events.map((e, i) => (
            <div key={i} style={entryStyle}>
              <span style={{ color: "#475569", fontSize: 10, minWidth: 70 }}>
                {new Date(e.time).toLocaleTimeString()}
              </span>
              <span style={{ color: levelColor[e.level] ?? "#94a3b8", fontSize: 10, minWidth: 36 }}>
                {e.level}
              </span>
              {e.namespace && (
                <span style={{ color: "#334155", fontSize: 10, minWidth: 60 }}>{e.namespace}</span>
              )}
              <span style={{ color: "#cbd5e1", fontSize: 11 }}>{e.message}</span>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      )}
    </div>
  );
}

const logContainer: React.CSSProperties = {
  borderTop: "1px solid #1e293b",
  background: "#020617",
  overflow: "hidden",
  transition: "height 0.2s",
  flexShrink: 0,
};
const headerStyle: React.CSSProperties = {
  display: "flex", justifyContent: "space-between", alignItems: "center",
  padding: "6px 16px", cursor: "pointer", height: 36, boxSizing: "border-box",
};
const listStyle: React.CSSProperties = {
  height: "calc(180px - 36px)", overflowY: "auto", padding: "4px 16px",
};
const entryStyle: React.CSSProperties = {
  display: "flex", gap: 10, marginBottom: 2, alignItems: "baseline",
};
