import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileEdit,
  Plug,
  Send,
  Sparkles,
  X,
} from "lucide-react";

interface OnboardingTourModalProps {
  onClose: () => void;
  onOpenMcpModal: () => void;
}

const SAMPLE_QUOTE = `Hi ops team, here is our January coffee & syrup restock quote:
Vendor: Third Coast Roastery & Syrups, Bengaluru (billing@thirdcoast.in)
- 20 kg Chikmagalur Pour-Over Roast @ ₹920/kg
- 12 bottles Artisanal Vanilla & Hazelnut Syrup @ ₹540/bottle
- Express Cold-Chain Courier @ ₹650
GST: 5% on roasted beans + 18% on syrups/courier = ₹1,422
Terms: 100% advance UPI before dispatch. Quote valid 48 hrs. Due 2026-01-10.`;

export function OnboardingTourModal({
  onClose,
  onOpenMcpModal,
}: OnboardingTourModalProps) {
  const [step, setStep] = useState(0);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const mcpUrl = `${window.location.origin}/mcp/default`;

  const steps = [
    {
      eyebrow: "Welcome to ClearSign · Step 1 of 4",
      title: "A café spend ledger that runs on Claude, with ₹0 AI inside",
      icon: <Sparkles size={16} color="var(--akira)" />,
      body: (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
            ClearSign has <strong>no AI API keys</strong> inside it. Cafe operators already pay for
            Claude—Claude reads messy roaster PDFs, dairy rate photos, and equipment quotes, then
            pushes structured vouchers here via <strong>MCP</strong>.
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 10,
              marginTop: 4,
            }}
          >
            <div
              style={{
                padding: 12,
                background: "var(--bg-paper)",
                border: "1px solid var(--border-warm)",
              }}
            >
              <div className="font-mono" style={{ fontSize: 11, fontWeight: 600, color: "var(--akira)" }}>
                1. CLAUDE PARSES &amp; FLAGS
              </div>
              <div style={{ fontSize: 13, color: "var(--ink-secondary)", marginTop: 4 }}>
                Extracts kg/unit rates, GST splits, and lock-in clauses—billed to the user’s Claude
                plan.
              </div>
            </div>
            <div
              style={{
                padding: 12,
                background: "var(--bg-paper)",
                border: "1px solid var(--border-warm)",
              }}
            >
              <div className="font-mono" style={{ fontSize: 11, fontWeight: 600, color: "var(--ink-primary)" }}>
                2. CLEARSIGN STAYS LIVE
              </div>
              <div style={{ fontSize: 13, color: "var(--ink-secondary)", marginTop: 4 }}>
                Stores every voucher, lets managers edit amounts, and serves live partner sign-off
                links.
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      eyebrow: "Connect Claude · Step 2 of 4",
      title: "Drop a messy supplier quote into Claude",
      icon: <Plug size={16} color="var(--akira)" />,
      body: (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
            Connect this live MCP link in Claude (<strong>Settings → Connectors → Add custom connector</strong>):
          </p>
          <div
            className="font-mono"
            style={{
              padding: "9px 11px",
              background: "var(--bg-paper)",
              border: "1px solid var(--border-warm)",
              fontSize: 12,
              wordBreak: "break-all",
            }}
          >
            {mcpUrl}
          </div>
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 6,
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 12.5, fontWeight: 500 }}>
                Try pasting this real-world cafe supplier quote into Claude:
              </span>
              <button
                className="btn"
                style={{ padding: "4px 10px", fontSize: 12 }}
                onClick={() => {
                  navigator.clipboard.writeText(
                    `Create an INR spend approval voucher in ClearSign from this quote and flag any risky terms:\n\n${SAMPLE_QUOTE}`
                  );
                  setCopiedPrompt(true);
                  setTimeout(() => setCopiedPrompt(false), 1800);
                }}
              >
                {copiedPrompt ? <Check size={12} color="var(--ok-text)" /> : <Copy size={12} />}
                <span>{copiedPrompt ? "Copied!" : "Copy Test Prompt"}</span>
              </button>
            </div>
            <pre
              className="font-mono"
              style={{
                margin: 0,
                padding: 10,
                background: "var(--bg-muted)",
                fontSize: 11.5,
                whiteSpace: "pre-wrap",
                color: "var(--ink-secondary)",
              }}
            >
              {SAMPLE_QUOTE}
            </pre>
          </div>
        </div>
      ),
    },
    {
      eyebrow: "Human Editing · Step 3 of 4",
      title: "Adjust quantities, GST, or flags before sign-off",
      icon: <FileEdit size={16} color="var(--akira)" />,
      body: (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
            The ledger is pre-loaded with realistic café vouchers (Chikmagalur beans, 2-group
            espresso machine lease, kraft cups, and daily milk crates in <strong>₹ INR</strong>).
          </p>
          <ul
            style={{
              margin: 0,
              paddingLeft: 18,
              color: "var(--ink-secondary)",
              display: "flex",
              flexDirection: "column",
              gap: 7,
              fontSize: 14,
            }}
          >
            <li>
              Click <strong style={{ color: "var(--ink-primary)" }}>Edit</strong> on any row to
              tweak kg/litre quantities, unit rates, GST, or contract flags.
            </li>
            <li>
              Every save recalculates totals and appends an entry to the{" "}
              <strong style={{ color: "var(--ink-primary)" }}>Audit Trail</strong>.
            </li>
            <li>
              Click <strong style={{ color: "var(--akira)" }}>Publish Approval Link</strong> to
              prepare the external sign-off sheet.
            </li>
          </ul>
        </div>
      ),
    },
    {
      eyebrow: "Partner Sign-Off · Step 4 of 4",
      title: "Share the live voucher — zero login required",
      icon: <Send size={16} color="var(--akira)" />,
      body: (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
            Unlike a chat transcript, ClearSign stays live for co-founders and partners after your
            Claude session ends.
          </p>
          <div
            style={{
              padding: 14,
              background: "var(--ok-bg)",
              border: "1px solid var(--ok-border)",
              color: "var(--ok-text)",
              fontSize: 13.5,
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
            }}
          >
            <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              Click <strong>Sign-Off</strong> (or <strong>Link</strong>) on any voucher to open the
              partner sheet, click <strong>Approve &amp; Clear Payment</strong> or{" "}
              <strong>Request Revisions</strong>, and watch the ledger stamp update immediately.
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--ink-muted)" }}>
            Reopen this walkthrough anytime via <strong>Guide</strong> in the top bar.
          </p>
        </div>
      ),
    },
  ];

  const current = steps[step];
  const isFirst = step === 0;
  const isLast = step === steps.length - 1;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-sheet"
        style={{ maxWidth: 600 }}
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
                display: "flex",
                alignItems: "center",
                gap: 7,
                fontSize: 10.5,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                color: "var(--akira)",
              }}
            >
              {current.icon}
              <span>{current.eyebrow}</span>
            </div>
            <h2 style={{ margin: "6px 0 0", fontSize: 25, lineHeight: 1.18 }}>
              {current.title}
            </h2>
          </div>
          <button
            className="icon-btn"
            onClick={onClose}
            aria-label="Close tutorial"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ minHeight: 170 }}>{current.body}</div>

        <div
          style={{
            marginTop: 22,
            paddingTop: 16,
            borderTop: "1px solid var(--border-warm)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {steps.map((_, idx) => (
              <button
                key={idx}
                onClick={() => setStep(idx)}
                aria-label={`Go to step ${idx + 1}`}
                style={{
                  width: idx === step ? 22 : 8,
                  height: 8,
                  borderRadius: 1,
                  border: "none",
                  padding: 0,
                  background: idx === step ? "var(--akira)" : "var(--border-strong)",
                  transition: "all 0.15s ease",
                }}
              />
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {isFirst ? (
              <button className="btn" onClick={onClose}>
                Skip guide
              </button>
            ) : (
              <button className="btn" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>
            )}

            {isLast ? (
              <>
                <button
                  className="btn"
                  onClick={() => {
                    onClose();
                    onOpenMcpModal();
                  }}
                >
                  <Plug size={14} />
                  <span>Open MCP Setup</span>
                </button>
                <button className="btn btn-akira" onClick={onClose}>
                  <span>Start Testing</span>
                </button>
              </>
            ) : (
              <button className="btn btn-akira" onClick={() => setStep((s) => s + 1)}>
                <span>Next</span>
                <ArrowRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
