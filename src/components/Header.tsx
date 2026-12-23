import { HelpCircle, Plus, Plug, RotateCcw } from "lucide-react";

interface HeaderProps {
  onNavigateHome: () => void;
  onNewPacket: () => void;
  onOpenMcpModal: () => void;
  onOpenTour: () => void;
  onResetDemo: () => void;
  resetting: boolean;
}

export function Header({
  onNavigateHome,
  onNewPacket,
  onOpenMcpModal,
  onOpenTour,
  onResetDemo,
  resetting,
}: HeaderProps) {
  return (
    <header
      style={{
        borderBottom: "1px solid var(--ink-primary)",
        background: "var(--bg-paper)",
        position: "sticky",
        top: 0,
        zIndex: 20,
      }}
    >
      <div
        className="container"
        style={{
          minHeight: 62,
          paddingTop: 8,
          paddingBottom: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <button
          onClick={onNavigateHome}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            background: "transparent",
            border: "none",
            padding: 0,
            color: "inherit",
            textAlign: "left",
          }}
        >
          <span
            aria-hidden
            style={{
              width: 28,
              height: 28,
              borderRadius: 2,
              background: "var(--akira)",
              color: "#fff",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              fontFamily: "var(--font-mono)",
              fontWeight: 600,
              fontSize: 13,
              letterSpacing: "0.02em",
              flexShrink: 0,
            }}
          >
            CS
          </span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span
              className="font-serif"
              style={{ fontSize: 22, fontWeight: 500, lineHeight: 1 }}
            >
              ClearSign
            </span>
            <span
              className="font-mono"
              style={{
                fontSize: 10.5,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--ink-secondary)",
              }}
            >
              Kissa Café Ledger · INR (₹)
            </span>
          </div>
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <button
            className="nav-link"
            onClick={onOpenTour}
            title="Show interactive product walkthrough"
          >
            <HelpCircle size={14} />
            <span>Guide</span>
          </button>

          <button
            className="nav-link"
            onClick={onResetDemo}
            disabled={resetting}
            title="Reset sample cafe spend vouchers"
          >
            <RotateCcw size={14} />
            <span>{resetting ? "Resetting…" : "Reset Ledger"}</span>
          </button>

          <button className="btn" onClick={onOpenMcpModal}>
            <span className="akira-dot" />
            <Plug size={14} />
            <span>Claude MCP</span>
          </button>

          <button className="btn btn-akira" onClick={onNewPacket}>
            <Plus size={14} />
            <span>New Voucher</span>
          </button>
        </div>
      </div>
    </header>
  );
}
