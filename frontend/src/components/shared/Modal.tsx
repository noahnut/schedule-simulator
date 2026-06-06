import React from "react";

interface Props {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function Modal({ title, onClose, children }: Props) {
  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ margin: 0, color: "#f1f5f9", fontSize: 16 }}>{title}</h3>
          <button onClick={onClose} style={closeBtnStyle}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: "fixed", inset: 0,
  background: "rgba(0,0,0,0.6)",
  display: "flex", alignItems: "center", justifyContent: "center",
  zIndex: 1000,
};

const modalStyle: React.CSSProperties = {
  background: "#0f172a",
  border: "1px solid #1e293b",
  borderRadius: 8,
  padding: 24,
  width: 480,
  maxHeight: "80vh",
  overflowY: "auto",
};

const closeBtnStyle: React.CSSProperties = {
  background: "none", border: "none", color: "#94a3b8",
  fontSize: 20, cursor: "pointer", lineHeight: 1,
};
