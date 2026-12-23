import { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, Play, X } from "lucide-react";

interface McpConnectModalProps {
  onClose: () => void;
}

export function McpConnectModal({ onClose }: McpConnectModalProps) {
  const mcpUrl = `${window.location.origin}/mcp/default`;
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedConfig, setCopiedConfig] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; tools: string[]; error?: string } | null>(
    null
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const desktopConfig = JSON.stringify(
    {
      mcpServers: {
        clearsign: {
          command: "npx",
          args: ["-y", "mcp-remote", mcpUrl],
        },
      },
    },
    null,
    2
  );

  const samplePrompt = `Create an INR spend approval voucher in ClearSign from this cafe supplier quote and flag any risky terms:

Vendor: Third Coast Roastery & Syrups, Bengaluru (billing@thirdcoast.in)
- 20 kg Chikmagalur Pour-Over Roast @ ₹920/kg
- 12 bottles Artisanal Vanilla & Hazelnut Syrup @ ₹540/bottle
- Express Cold-Chain Courier @ ₹650
GST: 5% on coffee + 18% on syrups/courier = ₹1,422
Terms: 100% advance UPI before dispatch. Price valid for 48 hours only. Due 2026-01-10.`;

  const copy = (text: string, which: "url" | "config" | "prompt") => {
    navigator.clipboard.writeText(text);
    if (which === "url") {
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } else if (which === "config") {
      setCopiedConfig(true);
      setTimeout(() => setCopiedConfig(false), 1800);
    } else {
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    }
  };

  const runLiveTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(mcpUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      });
      const json = await res.json();
      const tools = (json?.result?.tools || []).map((t: { name: string }) => t.name);
      setTestResult({ ok: tools.length > 0, tools });
    } catch (err) {
      setTestResult({
        ok: false,
        tools: [],
        error: err instanceof Error ? err.message : "Failed to reach MCP endpoint",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        style={{ maxWidth: 650 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <div
              className="font-mono"
              style={{
                fontSize: 10.5,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--akira)",
              }}
            >
              Model Context Protocol · ₹0.00 AI Cost
            </div>
            <h2 style={{ margin: "4px 0 0", fontSize: 25 }}>Connect ClearSign to Claude</h2>
          </div>
          <button
            className="icon-btn"
            onClick={onClose}
            aria-label="Close MCP dialog"
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--ink-secondary)" }}>
          Claude parses supplier PDFs, WhatsApp quotes, and receipts on the user’s own Claude
          plan. ClearSign persists every voucher, allows human edits, and hosts live sign-off links.
        </p>

        {/* Live MCP Endpoint */}
        <div style={{ marginBottom: 18 }}>
          <label style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
            1. Remote MCP Endpoint URL (Claude.ai Custom Connector)
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              readOnly
              value={mcpUrl}
              className="font-mono"
              style={{ flex: "1 1 240px", fontSize: 12.5, background: "var(--bg-paper)" }}
            />
            <button className="btn" onClick={() => copy(mcpUrl, "url")}>
              {copiedUrl ? <Check size={14} color="var(--ok-text)" /> : <Copy size={14} />}
              <span>{copiedUrl ? "Copied" : "Copy URL"}</span>
            </button>
            <button className="btn btn-akira" onClick={runLiveTest} disabled={testing}>
              <Play size={13} />
              <span>{testing ? "Testing…" : "Test"}</span>
            </button>
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 6 }}>
            In Claude.ai: <strong>Settings → Connectors → Add custom connector</strong> → paste this URL.
          </div>

          {testResult && (
            <div
              style={{
                marginTop: 10,
                padding: "9px 12px",
                fontSize: 13,
                background: testResult.ok ? "var(--ok-bg)" : "var(--akira-soft)",
                border: `1px solid ${testResult.ok ? "var(--ok-border)" : "var(--akira)"}`,
                color: testResult.ok ? "var(--ok-text)" : "var(--akira)",
              }}
            >
              {testResult.ok ? (
                <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                  <CheckCircle2 size={15} />
                  <span>
                    MCP live! Discovered {testResult.tools.length} tools:{" "}
                    <span className="font-mono">{testResult.tools.join(", ")}</span>
                  </span>
                </div>
              ) : (
                <div>Test failed: {testResult.error || "No tools returned"}</div>
              )}
            </div>
          )}
        </div>

        {/* Claude Desktop Fallback */}
        <div style={{ marginBottom: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 6,
            }}
          >
            <label style={{ fontSize: 12.5, fontWeight: 600 }}>
              2. Or connect via Claude Desktop (`claude_desktop_config.json`)
            </label>
            <button className="btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => copy(desktopConfig, "config")}>
              {copiedConfig ? <Check size={12} color="var(--ok-text)" /> : <Copy size={12} />}
              <span>{copiedConfig ? "Copied" : "Copy JSON"}</span>
            </button>
          </div>
          <pre
            className="font-mono"
            style={{
              margin: 0,
              padding: 12,
              background: "var(--bg-paper)",
              border: "1px solid var(--border-warm)",
              fontSize: 12,
              overflowX: "auto",
            }}
          >
            {desktopConfig}
          </pre>
        </div>

        {/* Sample Prompt */}
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 6,
            }}
          >
            <label style={{ fontSize: 12.5, fontWeight: 600 }}>
              3. Sample Café Vendor Quote to Paste into Claude
            </label>
            <button className="btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => copy(samplePrompt, "prompt")}>
              {copiedPrompt ? <Check size={12} color="var(--ok-text)" /> : <Copy size={12} />}
              <span>{copiedPrompt ? "Copied" : "Copy Prompt"}</span>
            </button>
          </div>
          <pre
            className="font-mono"
            style={{
              margin: 0,
              padding: 12,
              background: "var(--bg-muted)",
              fontSize: 11.5,
              whiteSpace: "pre-wrap",
              color: "var(--ink-primary)",
            }}
          >
            {samplePrompt}
          </pre>
        </div>
      </div>
    </div>
  );
}
