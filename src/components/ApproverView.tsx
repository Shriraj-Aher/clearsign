import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MessageSquareWarning,
  ShieldCheck,
} from "lucide-react";
import type { ApprovalPacket } from "../types";
import { api, formatDateTime, formatMoney, statusLabel } from "../api";

interface ApproverViewProps {
  token: string;
  onBackToWorkspace: () => void;
  onDecisionUpdated: (pkt: ApprovalPacket) => void;
}

export function ApproverView({
  token,
  onBackToWorkspace,
  onDecisionUpdated,
}: ApproverViewProps) {
  const [packet, setPacket] = useState<ApprovalPacket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [approverName, setApproverName] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getPublicPacket(token)
      .then((data) => {
        if (!active) return;
        setPacket(data);
        if (data.approver_name) setApproverName(data.approver_name);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Approval link not found");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const submitDecision = async (decision: "approved" | "changes_requested") => {
    if (!approverName.trim()) {
      setError("Please enter your name to stamp this voucher.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const updated = await api.decidePublicPacket(token, {
        decision,
        approver_name: approverName.trim(),
        approver_comment: comment.trim() || undefined,
      });
      setPacket(updated);
      setComment("");
      onDecisionUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record decision");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg-paper)", paddingBottom: 72 }}>
      <div
        style={{
          borderBottom: "1px solid var(--ink-primary)",
          background: "var(--bg-paper)",
        }}
      >
        <div
          className="container"
          style={{
            height: 58,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: 2,
                background: "var(--akira)",
                color: "#fff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "var(--font-mono)",
                fontWeight: 600,
                fontSize: 11,
              }}
            >
              CS
            </span>
            <span className="font-serif" style={{ fontSize: 19 }}>
              ClearSign · Partner Sign-Off Voucher
            </span>
          </div>

          <button className="nav-link" onClick={onBackToWorkspace}>
            <ArrowLeft size={14} />
            <span>Open Spend Ledger</span>
          </button>
        </div>
      </div>

      <div className="container" style={{ maxWidth: 800, paddingTop: 32 }}>
        {loading ? (
          <div className="sheet" style={{ padding: 48, textAlign: "center", color: "var(--ink-muted)" }}>
            Loading approval voucher…
          </div>
        ) : !packet ? (
          <div className="sheet" style={{ padding: 40, textAlign: "center" }}>
            <h2 style={{ margin: "0 0 8px" }}>Approval link not found</h2>
            <p style={{ margin: 0, color: "var(--ink-secondary)" }}>{error}</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div
              className="sheet"
              style={{
                padding: 30,
                borderTop: "4px solid var(--ink-primary)",
                position: "relative",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: 16,
                  paddingBottom: 20,
                  borderBottom: "1px solid var(--ink-primary)",
                }}
              >
                <div style={{ maxWidth: 460 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <span className={`stamp stamp-${packet.status}`}>
                      {statusLabel(packet.status)}
                    </span>
                    <span className="font-mono" style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                      VOUCHER {packet.id.toUpperCase()}
                    </span>
                  </div>
                  <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.15 }}>{packet.title}</h1>
                  <div style={{ marginTop: 8, fontSize: 14, color: "var(--ink-secondary)" }}>
                    Payee:{" "}
                    <strong style={{ color: "var(--ink-primary)" }}>{packet.vendor_name}</strong>
                    {packet.vendor_email ? ` · ${packet.vendor_email}` : ""}
                  </div>
                </div>

                <div style={{ textAlign: "right" }}>
                  <div
                    className="font-mono"
                    style={{ fontSize: 10.5, letterSpacing: "0.08em", color: "var(--ink-muted)" }}
                  >
                    NET PAYABLE ({packet.currency})
                  </div>
                  <div
                    className="font-mono"
                    style={{ fontSize: 30, fontWeight: 600, color: "var(--ink-primary)", marginTop: 2 }}
                  >
                    {formatMoney(packet.total_amount, packet.currency)}
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-secondary)", marginTop: 2 }}>
                    {packet.cost_center} · {packet.payment_terms}
                  </div>
                  {packet.due_date && (
                    <div className="font-mono" style={{ fontSize: 11.5, color: "var(--ink-muted)", marginTop: 2 }}>
                      Due {packet.due_date}
                    </div>
                  )}
                </div>
              </div>

              {packet.status === "approved" && (
                <div
                  style={{
                    marginTop: 18,
                    padding: "12px 16px",
                    background: "var(--ok-bg)",
                    border: "1.5px solid var(--ok-border)",
                    color: "var(--ok-text)",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                  }}
                >
                  <CheckCircle2 size={20} style={{ marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <div className="font-mono" style={{ fontSize: 12, fontWeight: 600 }}>
                      APPROVED &amp; STAMPED BY {packet.approver_name?.toUpperCase()}
                    </div>
                    {packet.approver_comment && (
                      <div style={{ fontSize: 14, marginTop: 3 }}>“{packet.approver_comment}”</div>
                    )}
                  </div>
                </div>
              )}

              {packet.status === "changes_requested" && (
                <div
                  style={{
                    marginTop: 18,
                    padding: "12px 16px",
                    background: "var(--akira-soft)",
                    border: "1.5px solid var(--akira)",
                    color: "var(--akira)",
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                  }}
                >
                  <MessageSquareWarning size={20} style={{ marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <div className="font-mono" style={{ fontSize: 12, fontWeight: 600 }}>
                      REVISIONS REQUESTED BY {packet.approver_name?.toUpperCase()}
                    </div>
                    {packet.approver_comment && (
                      <div style={{ fontSize: 14, marginTop: 3 }}>“{packet.approver_comment}”</div>
                    )}
                  </div>
                </div>
              )}

              {packet.flags.length > 0 && (
                <div
                  style={{
                    marginTop: 18,
                    padding: "12px 14px",
                    background: "var(--akira-soft)",
                    borderLeft: "3px solid var(--akira)",
                  }}
                >
                  <div
                    className="font-mono"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: "0.07em",
                      textTransform: "uppercase",
                      color: "var(--akira)",
                      marginBottom: 6,
                    }}
                  >
                    <AlertTriangle size={14} />
                    <span>Contract &amp; Pricing Flags</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 18, color: "var(--ink-primary)", fontSize: 13.5 }}>
                    {packet.flags.map((f, idx) => (
                      <li key={idx} style={{ marginBottom: 3 }}>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Line Items Table */}
              <div style={{ marginTop: 24, overflowX: "auto" }}>
                <div style={{ minWidth: 480 }}>
                  <div
                    className="font-mono"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "minmax(0, 1fr) 70px 115px 125px",
                      gap: 10,
                      fontSize: 10.5,
                      letterSpacing: "0.07em",
                      textTransform: "uppercase",
                      color: "var(--ink-muted)",
                      paddingBottom: 8,
                      borderBottom: "1px solid var(--ink-primary)",
                    }}
                  >
                    <span>Particulars</span>
                    <span style={{ textAlign: "right" }}>Qty</span>
                    <span style={{ textAlign: "right" }}>Rate ({packet.currency})</span>
                    <span style={{ textAlign: "right" }}>Amount ({packet.currency})</span>
                  </div>

                  {packet.line_items.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 1fr) 70px 115px 125px",
                        gap: 10,
                        padding: "11px 0",
                        borderBottom: "1px solid var(--border-warm)",
                        fontSize: 14,
                      }}
                    >
                      <span>{item.description}</span>
                      <span className="font-mono" style={{ textAlign: "right", color: "var(--ink-secondary)" }}>
                        {item.quantity}
                      </span>
                      <span className="font-mono" style={{ textAlign: "right", color: "var(--ink-secondary)" }}>
                        {formatMoney(item.unit_price, packet.currency)}
                      </span>
                      <span className="font-mono" style={{ textAlign: "right", fontWeight: 500 }}>
                        {formatMoney(item.total, packet.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  marginTop: 14,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                  gap: 6,
                  fontSize: 14,
                }}
              >
                <div style={{ display: "flex", gap: 28 }}>
                  <span style={{ color: "var(--ink-secondary)" }}>Taxable Subtotal</span>
                  <span className="font-mono" style={{ minWidth: 120, textAlign: "right" }}>
                    {formatMoney(packet.subtotal, packet.currency)}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 28 }}>
                  <span style={{ color: "var(--ink-secondary)" }}>GST / Tax</span>
                  <span className="font-mono" style={{ minWidth: 120, textAlign: "right" }}>
                    {formatMoney(packet.tax_amount, packet.currency)}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: 28,
                    fontSize: 17,
                    fontWeight: 600,
                    marginTop: 4,
                    paddingTop: 8,
                    borderTop: "1.5px solid var(--ink-primary)",
                  }}
                >
                  <span>Net Payable</span>
                  <span
                    className="font-mono"
                    style={{ minWidth: 120, textAlign: "right", color: "var(--akira)" }}
                  >
                    {formatMoney(packet.total_amount, packet.currency)}
                  </span>
                </div>
              </div>

              {(packet.internal_notes || packet.source_summary) && (
                <div
                  style={{
                    marginTop: 20,
                    padding: "12px 14px",
                    background: "var(--bg-paper)",
                    border: "1px solid var(--border-warm)",
                    fontSize: 13.5,
                    color: "var(--ink-secondary)",
                  }}
                >
                  {packet.internal_notes && (
                    <div style={{ marginBottom: packet.source_summary ? 6 : 0 }}>
                      <strong style={{ color: "var(--ink-primary)" }}>Ops Note:</strong>{" "}
                      {packet.internal_notes}
                    </div>
                  )}
                  {packet.source_summary && (
                    <div className="font-mono" style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                      Source: {packet.source_summary}
                    </div>
                  )}
                </div>
              )}

              {/* Sign-off Box */}
              <div
                style={{
                  marginTop: 24,
                  paddingTop: 20,
                  borderTop: "1px solid var(--ink-primary)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <ShieldCheck size={18} color="var(--akira)" />
                  <h3 style={{ margin: 0, fontSize: 21 }}>
                    Partner Sign-Off ({packet.approver_role || "Managing Partner"})
                  </h3>
                </div>

                {error && (
                  <div
                    style={{
                      marginBottom: 12,
                      padding: "8px 12px",
                      background: "var(--akira-soft)",
                      color: "var(--akira)",
                      fontSize: 13.5,
                    }}
                  >
                    {error}
                  </div>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
                  <input
                    value={approverName}
                    onChange={(e) => setApproverName(e.target.value)}
                    placeholder="Your name & role (e.g. Ananya Iyer, Managing Partner)"
                  />
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Optional payout release instruction or revision note…"
                  />
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
                  <button
                    className="btn btn-akira"
                    onClick={() => submitDecision("approved")}
                    disabled={submitting}
                    style={{ padding: "10px 18px" }}
                  >
                    <CheckCircle2 size={15} />
                    <span>{submitting ? "Stamping…" : "Approve & Clear Payment"}</span>
                  </button>
                  <button
                    className="btn"
                    onClick={() => submitDecision("changes_requested")}
                    disabled={submitting}
                    style={{ padding: "10px 16px" }}
                  >
                    <MessageSquareWarning size={15} />
                    <span>Request Revisions</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Compact Audit Log */}
            <div className="sheet" style={{ padding: 20 }}>
              <h3 style={{ margin: "0 0 12px", fontSize: 19 }}>Voucher Audit Trail</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {packet.audit_log.map((evt) => (
                  <div
                    key={evt.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <strong>{evt.actor}</strong>{" "}
                      <span style={{ color: "var(--ink-secondary)" }}>
                        ({evt.action.replace(/_/g, " ")})
                      </span>
                      {evt.note ? ` — ${evt.note}` : ""}
                    </div>
                    <div className="font-mono" style={{ fontSize: 11.5, color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                      {formatDateTime(evt.timestamp)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
