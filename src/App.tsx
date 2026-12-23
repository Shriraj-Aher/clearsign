import { useCallback, useEffect, useState } from "react";
import type { ApprovalPacket } from "./types";
import { api } from "./api";
import { Header } from "./components/Header";
import { Dashboard } from "./components/Dashboard";
import { PacketEditor } from "./components/PacketEditor";
import { ApproverView } from "./components/ApproverView";
import { McpConnectModal } from "./components/McpConnectModal";
import { OnboardingTourModal } from "./components/OnboardingTourModal";

const TOUR_STORAGE_KEY = "clearsign_onboarding_seen_v1";

type Route =
  | { kind: "dashboard" }
  | { kind: "new" }
  | { kind: "edit"; id: string }
  | { kind: "approve"; token: string };

function parseRoute(pathname: string): Route {
  if (pathname === "/packets/new") return { kind: "new" };
  const editMatch = pathname.match(/^\/packets\/([^/]+)$/);
  if (editMatch) return { kind: "edit", id: decodeURIComponent(editMatch[1]) };
  const approveMatch = pathname.match(/^\/approve\/([^/]+)$/);
  if (approveMatch) return { kind: "approve", token: decodeURIComponent(approveMatch[1]) };
  return { kind: "dashboard" };
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const [packets, setPackets] = useState<ApprovalPacket[]>([]);
  const [loading, setLoading] = useState(true);
  const [showMcpModal, setShowMcpModal] = useState(false);
  const [showTour, setShowTour] = useState(() => {
    try {
      const path = window.location.pathname;
      if (path.startsWith("/approve/")) return false;
      return !window.localStorage.getItem(TOUR_STORAGE_KEY);
    } catch {
      return false;
    }
  });
  const [resetting, setResetting] = useState(false);

  const closeTour = useCallback(() => {
    setShowTour(false);
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
  }, []);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, "", path);
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const refreshPackets = useCallback(async () => {
    try {
      const list = await api.listPackets();
      setPackets(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshPackets();
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    const onFocus = () => {
      if (parseRoute(window.location.pathname).kind === "dashboard") {
        refreshPackets();
      }
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshPackets]);

  const handleSaved = (saved: ApprovalPacket) => {
    setPackets((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      const next = exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
      return next;
    });
    if (route.kind === "new") {
      navigate(`/packets/${saved.id}`);
    }
  };

  const handleDeleted = (id: string) => {
    setPackets((prev) => prev.filter((p) => p.id !== id));
    navigate("/");
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      const fresh = await api.resetDemo();
      setPackets(fresh);
      navigate("/");
    } finally {
      setResetting(false);
    }
  };

  if (route.kind === "approve") {
    return (
      <ApproverView
        token={route.token}
        onBackToWorkspace={() => {
          refreshPackets();
          navigate("/");
        }}
        onDecisionUpdated={(updated) => {
          setPackets((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
      />
    );
  }

  const editingPacket =
    route.kind === "edit" ? packets.find((p) => p.id === route.id) ?? null : null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header
        onNavigateHome={() => {
          refreshPackets();
          navigate("/");
        }}
        onNewPacket={() => navigate("/packets/new")}
        onOpenMcpModal={() => {
          closeTour();
          setShowMcpModal(true);
        }}
        onOpenTour={() => {
          setShowMcpModal(false);
          setShowTour(true);
        }}
        onResetDemo={handleResetDemo}
        resetting={resetting}
      />

      {route.kind === "dashboard" && (
        <Dashboard
          packets={packets}
          loading={loading}
          onEditPacket={(id) => navigate(`/packets/${id}`)}
          onOpenApprover={(token) => navigate(`/approve/${token}`)}
          onOpenMcpModal={() => {
            closeTour();
            setShowMcpModal(true);
          }}
        />
      )}

      {route.kind === "new" && (
        <PacketEditor
          key="new"
          packet={null}
          onBack={() => {
            refreshPackets();
            navigate("/");
          }}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
          onOpenApprover={(token) => navigate(`/approve/${token}`)}
        />
      )}

      {route.kind === "edit" && loading && (
        <main className="container" style={{ paddingTop: 40 }}>
          <div className="sheet" style={{ padding: 40, textAlign: "center", color: "var(--ink-muted)" }}>
            Loading café spend voucher…
          </div>
        </main>
      )}

      {route.kind === "edit" && !loading && !editingPacket && (
        <main className="container" style={{ paddingTop: 40 }}>
          <div className="sheet" style={{ padding: 40, textAlign: "center" }}>
            <h2 style={{ margin: "0 0 8px" }}>Spend voucher not found</h2>
            <p style={{ margin: "0 0 16px", color: "var(--ink-secondary)" }}>
              This voucher may have been deleted or reset.
            </p>
            <button className="btn btn-akira" onClick={() => navigate("/")}>
              Back to Spend Ledger
            </button>
          </div>
        </main>
      )}

      {route.kind === "edit" && !loading && editingPacket && (
        <PacketEditor
          key={editingPacket.id}
          packet={editingPacket}
          onBack={() => {
            refreshPackets();
            navigate("/");
          }}
          onSaved={handleSaved}
          onDeleted={handleDeleted}
          onOpenApprover={(token) => navigate(`/approve/${token}`)}
        />
      )}

      <footer
        style={{
          marginTop: "auto",
          borderTop: "1px solid var(--border-warm)",
          padding: "16px 0",
          fontSize: 12,
          color: "var(--ink-muted)",
        }}
      >
        <div
          className="container font-mono"
          style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}
        >
          <span>CLEARSIGN · ₹0.00 AI INSIDE (RUNS ON CUSTOMER CLAUDE MCP)</span>
          <span>MCP ENDPOINT: /mcp/default</span>
        </div>
      </footer>

      {showMcpModal && <McpConnectModal onClose={() => setShowMcpModal(false)} />}
      {showTour && (
        <OnboardingTourModal
          onClose={closeTour}
          onOpenMcpModal={() => setShowMcpModal(true)}
        />
      )}
    </div>
  );
}
