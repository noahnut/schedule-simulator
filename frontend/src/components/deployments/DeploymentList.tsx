import React, { useState } from "react";
import { scaleDeployment, deleteDeployment, createDeployment, simulateDeployment } from "../../api";
import { useCluster } from "../../context/ClusterContext";

type SimMode = "off" | "fixed" | "random";

export function DeploymentList() {
  const { state, refresh } = useCluster();
  const [error, setError] = useState<string | null>(null);

  // Create form state
  const [name, setName] = useState("");
  const [ns, setNs] = useState("default");
  const [replicas, setReplicas] = useState("2");
  const [appLabel, setAppLabel] = useState("");
  const [cpuReq, setCpuReq] = useState("250");
  const [cpuLim, setCpuLim] = useState("250");
  const [memReq, setMemReq] = useState("256");
  const [memLim, setMemLim] = useState("256");
  const [showForm, setShowForm] = useState(false);

  // Simulate form state
  const [simOpen, setSimOpen] = useState<string | null>(null);
  const [simMode, setSimMode] = useState<SimMode>("off");
  const [simCpu, setSimCpu] = useState("");
  const [simMem, setSimMem] = useState("");

  const deployments = state?.deployments ?? [];
  const replicaSets = state?.replicaSets ?? [];
  const namespaces = state?.namespaces.map((n) => n.name) ?? [];

  function getReady(depName: string, depNs: string) {
    const rsName = depName + "-rs";
    const rs = replicaSets.find((r) => r.name === rsName && r.namespace === depNs);
    return rs ? `${rs.readyReplicas}/${rs.desiredReplicas}` : "0/0";
  }

  function openSim(depId: string) {
    if (simOpen === depId) {
      setSimOpen(null);
    } else {
      setSimOpen(depId);
      setSimMode("off");
      setSimCpu("");
      setSimMem("");
    }
  }

  async function handleScale(depName: string, depNs: string, currentReplicas: number) {
    const input = prompt("New replica count:", String(currentReplicas));
    if (input === null) return;
    const n = parseInt(input);
    if (isNaN(n) || n < 0) return;
    try {
      await scaleDeployment(depName, depNs, n);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleDelete(depName: string, depNs: string) {
    if (!confirm(`Delete deployment ${depName}?`)) return;
    try {
      await deleteDeployment(depName, depNs);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleSimulate(depName: string, depNs: string) {
    setError(null);
    const mode = simMode === "off" ? "" : simMode;
    const targetCpu = simMode !== "off" ? parseInt(simCpu) || 0 : 0;
    const targetMem = simMode !== "off" ? parseInt(simMem) || 0 : 0;
    try {
      await simulateDeployment(depName, depNs, { mode, targetCpu, targetMem });
      setSimOpen(null);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const selector = appLabel ? { app: appLabel } : { app: name };
      await createDeployment({
        name,
        namespace: ns,
        replicas: parseInt(replicas),
        selector,
        template: {
          labels: selector,
          resources: {
            requests: { cpu: parseInt(cpuReq), memory: parseInt(memReq) },
            limits:   { cpu: parseInt(cpuLim), memory: parseInt(memLim) },
          },
        },
      });
      setName(""); setAppLabel("");
      setShowForm(false);
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
    }
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={sectionTitle}>Deployments</div>
        <button onClick={() => setShowForm(!showForm)} style={addBtnStyle}>
          {showForm ? "Cancel" : "+ New"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} style={formStyle}>
          <input style={inputStyle} placeholder="name" value={name} onChange={(e) => setName(e.target.value)} required />
          <select style={inputStyle} value={ns} onChange={(e) => setNs(e.target.value)}>
            {namespaces.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <input style={inputStyle} placeholder="replicas" type="number" value={replicas} onChange={(e) => setReplicas(e.target.value)} min={0} />
          <div style={{ display: "grid", gridTemplateColumns: "48px 1fr 1fr", gap: "4px 6px", alignItems: "center" }}>
            {/* header */}
            <span />
            <span style={fieldLabel}>CPU (m)</span>
            <span style={fieldLabel}>Mem (MiB)</span>
            {/* requests row */}
            <span style={fieldLabel}>Request</span>
            <input style={gridInput} type="number" value={cpuReq} onChange={(e) => setCpuReq(e.target.value)} placeholder="250" />
            <input style={gridInput} type="number" value={memReq} onChange={(e) => setMemReq(e.target.value)} placeholder="256" />
            {/* limits row */}
            <span style={fieldLabel}>Limit</span>
            <input style={gridInput} type="number" value={cpuLim} onChange={(e) => setCpuLim(e.target.value)} placeholder="250" />
            <input style={gridInput} type="number" value={memLim} onChange={(e) => setMemLim(e.target.value)} placeholder="256" />
          </div>
          <input style={inputStyle} placeholder="app= label (optional)" value={appLabel} onChange={(e) => setAppLabel(e.target.value)} />
          <button type="submit" style={btnStyle}>Create</button>
        </form>
      )}

      {deployments.length === 0 && !showForm && (
        <div style={{ color: "#334155", fontSize: 12, textAlign: "center", padding: "8px 0" }}>No deployments</div>
      )}

      {deployments.map((d) => (
        <div key={d.id} style={depCard}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <span style={{ color: "#f1f5f9", fontSize: 13, fontWeight: 500 }}>{d.name}</span>
              <span style={{ color: "#475569", fontSize: 11, marginLeft: 6 }}>{d.namespace}</span>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span style={readyBadge}>{getReady(d.name, d.namespace)}</span>
              <button onClick={() => handleScale(d.name, d.namespace, d.replicas)} style={iconBtnStyle} title="Scale">⇅</button>
              <button onClick={() => openSim(d.id)} style={{ ...iconBtnStyle, color: simOpen === d.id ? "#f59e0b" : "#64748b" }} title="Simulate usage">⟳</button>
              <button onClick={() => handleDelete(d.name, d.namespace)} style={{ ...iconBtnStyle, color: "#ef4444" }} title="Delete">×</button>
            </div>
          </div>

          <div style={resourceBlock}>
            <div>CPU &nbsp; req <span style={valStyle}>{d.template.resources.requests.cpu}m</span> &nbsp;·&nbsp; lim <span style={valStyle}>{d.template.resources.limits.cpu}m</span></div>
            <div>Mem &nbsp; req <span style={valStyle}>{d.template.resources.requests.memory}Mi</span> &nbsp;·&nbsp; lim <span style={valStyle}>{d.template.resources.limits.memory}Mi</span></div>
          </div>

          {simOpen === d.id && (
            <div style={simFormStyle}>
              <div style={{ display: "flex", gap: 12, marginBottom: 8 }}>
                {(["off", "fixed", "random"] as SimMode[]).map((m) => (
                  <label key={m} style={{ cursor: "pointer", fontSize: 12, color: simMode === m ? "#f1f5f9" : "#64748b", display: "flex", alignItems: "center", gap: 4 }}>
                    <input type="radio" value={m} checked={simMode === m} onChange={() => setSimMode(m)} />
                    {m}
                  </label>
                ))}
              </div>
              {simMode !== "off" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 8 }}>
                  <input
                    style={gridInput}
                    placeholder={simMode === "random" ? "max cpu (m)" : "cpu (m)"}
                    type="number"
                    value={simCpu}
                    onChange={(e) => setSimCpu(e.target.value)}
                  />
                  <input
                    style={gridInput}
                    placeholder={simMode === "random" ? "max mem (Mi)" : "mem (Mi)"}
                    type="number"
                    value={simMem}
                    onChange={(e) => setSimMem(e.target.value)}
                  />
                </div>
              )}
              <button onClick={() => handleSimulate(d.name, d.namespace)} style={btnStyle}>Apply</button>
            </div>
          )}
        </div>
      ))}

      {error && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 6 }}>{error}</div>}
    </div>
  );
}

const sectionTitle: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 1 };
const formStyle: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 6, marginBottom: 10, background: "#0f172a", border: "1px solid #1e293b", borderRadius: 6, padding: 10 };
const inputStyle: React.CSSProperties = { background: "#1e293b", border: "1px solid #334155", color: "#f1f5f9", borderRadius: 4, padding: "6px 8px", fontSize: 12 };
const btnStyle: React.CSSProperties = { background: "#3b82f6", color: "#fff", border: "none", borderRadius: 4, padding: "6px", cursor: "pointer", fontSize: 12, width: "100%" };
const addBtnStyle: React.CSSProperties = { background: "none", border: "1px solid #334155", color: "#64748b", borderRadius: 4, padding: "4px 10px", fontSize: 12, cursor: "pointer" };
const depCard: React.CSSProperties = { background: "#0f172a", border: "1px solid #1e293b", borderRadius: 6, padding: "8px 10px", marginBottom: 6 };
const readyBadge: React.CSSProperties = { fontSize: 11, background: "#1e293b", color: "#22c55e", borderRadius: 10, padding: "2px 8px" };
const iconBtnStyle: React.CSSProperties = { background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 16 };
const resourceBlock: React.CSSProperties = { fontSize: 11, color: "#475569", marginTop: 6, lineHeight: 1.8 };
const valStyle: React.CSSProperties = { color: "#94a3b8" };
const fieldLabel: React.CSSProperties = { fontSize: 10, color: "#475569", marginBottom: 2 };
const gridInput: React.CSSProperties = { ...{ background: "#1e293b", border: "1px solid #334155", color: "#f1f5f9", borderRadius: 4, padding: "6px 8px", fontSize: 12 }, width: "100%", boxSizing: "border-box" };
const simFormStyle: React.CSSProperties = { marginTop: 8, padding: "8px", background: "#0a0f1e", border: "1px solid #334155", borderRadius: 6 };
