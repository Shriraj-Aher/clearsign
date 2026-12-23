import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Search,
} from "lucide-react";
import type { ApprovalPacket, PacketStatus } from "../types";
import { formatDateTime, formatMoney, statusLabel } from "../api";

interface DashboardProps {
  packets: ApprovalPacket[];
  loading: boolean;
  onEditPacket: (id: string) => void;
  onOpenApprover: (token: string) => void;
  onOpenMcpModal: () => void;
}

const FILTERS: { key: "all" | PacketStatus; label: string }[] = [
  { key: "all", label: "All Vouchers" },
  { key: "pending_approval", label: "Pending" },
  { key: "draft", label: "Drafts" },
  { key: "changes_requested", label: "Revisions" },
  { key: "approved", label: "Approved" },
];

function summarizeBucket(list: ApprovalPacket[]) {
  const inrList = list.filter((p) => (p.currency || "INR").toUpperCase() === "INR");
  const otherList = list.filter((p) => (p.currency || "INR").toUpperCase() !== "INR");
  if (otherList.length > 0 && inrList.length === 0) {
    const firstCur = otherList[0].currency;
    const same = otherList.every((p) => p.currency === firstCur);
    if (same) {
      return {
        display: formatMoney(
          otherList.reduce((acc, p) => acc + (p.total_amount || 0), 0),
          firstCur
        ),
        otherCount: 0,
      };
    }
  }
  return {
    display: formatMoney(
      inrList.reduce((acc, p) => acc + (p.total_amount || 0), 0),
      "INR"
    ),
    otherCount: otherList.length,
  };
}

export function Dashboard({
  packets,
  loading,
  onEditPacket,
  onOpenApprover,
  onOpenMcpModal,
}: DashboardProps) {
  const [filter, setFilter] = useState<"all" | PacketStatus>("all");
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const pending = packets.filter((p) => p.status === "pending_approval");
    const approved = packets.filter((p) => p.status === "approved");
    const openOther = packets.filter(
      (p) => p.status === "draft" || p.status === "changes_requested"
    );

    const openFlags = packets
      .filter((p) => p.status !== "approved")
      .reduce((acc, p) => acc + p.flags.length, 0);

    return {
      pendingSummary: summarizeBucket(pending),
      pendingCount: pending.length,
      approvedSummary: summarizeBucket(approved),
      approvedCount: approved.length,
      draftRevSummary: summarizeBucket(openOther),
      draftRevCount: openOther.length,
      openFlags,
    };
  }, [packets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return packets.filter((p) => {
      if (filter !== "all" && p.status !== filter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.vendor_name.toLowerCase().includes(q) ||
        p.cost_center.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [packets, filter, query]);

  const copyApproverLink = (pkt: ApprovalPacket) => {
    const url = `${window.location.origin}/approve/${pkt.public_token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(pkt.id);
    setTimeout(() => setCopiedId((prev) => (prev === pkt.id ? null : prev)), 1800);
  };

  return (
    <main className="container" style={{ paddingTop: 28, paddingBottom: 64 }}>
      {/* Editorial Masthead Section */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: 16,
          marginBottom: 22,
        }}
      >
        <div>
          <div
            className="font-mono"
            style={{
              fontSize: 11,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: "var(--akira)",
              marginBottom: 6,
            }}
          >
            Spend Control · Zero-AI Intake
          </div>
          <h1 style={{ margin: 0, fontSize: 36, lineHeight: 1.08 }}>
            Vendor Quotes &amp; Approval Ledger
          </h1>
          <p style={{ margin: "8px 0 0", color: "var(--ink-secondary)", maxWidth: 640 }}>
            Paste supplier proformas, dairy rate sheets, or SaaS invoices into Claude. Claude
            parses line items on your plan and sends editable sign-off vouchers here.
          </p>
        </div>

        <button className="btn" onClick={onOpenMcpModal}>
          <span className="akira-dot" />
          <span>Send Quote from Claude</span>
        </button>
      </div>

      {/* Unified Architectural Statement Strip */}
      <section className="metrics-strip" style={{ marginBottom: 24 }}>
        <div className="metric-cell">
          <div
            className="font-mono"
            style={{ fontSize: 10.5, letterSpacing: "0.08em", color: "var(--ink-muted)" }}
          >
            PENDING SIGN-OFF
          </div>
          <div className="font-mono" style={{ fontSize: 22, fontWeight: 500, marginTop: 6 }}>
            {stats.pendingSummary.display}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 3 }}>
            {stats.pendingCount} voucher{stats.pendingCount === 1 ? "" : "s"} awaiting partner link
            {stats.pendingSummary.otherCount > 0 ? ` (+${stats.pendingSummary.otherCount} non-INR)` : ""}
          </div>
        </div>

        <div className="metric-cell">
          <div
            className="font-mono"
            style={{ fontSize: 10.5, letterSpacing: "0.08em", color: "var(--ink-muted)" }}
          >
            APPROVED THIS CYCLE
          </div>
          <div
            className="font-mono"
            style={{ fontSize: 22, fontWeight: 500, marginTop: 6, color: "var(--ok-text)" }}
          >
            {stats.approvedSummary.display}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 3 }}>
            {stats.approvedCount} stamped &amp; cleared for payout
            {stats.approvedSummary.otherCount > 0 ? ` (+${stats.approvedSummary.otherCount} non-INR)` : ""}
          </div>
        </div>

        <div className="metric-cell">
          <div
            className="font-mono"
            style={{ fontSize: 10.5, letterSpacing: "0.08em", color: "var(--ink-muted)" }}
          >
            DRAFTS &amp; REVISIONS
          </div>
          <div className="font-mono" style={{ fontSize: 22, fontWeight: 500, marginTop: 6 }}>
            {stats.draftRevSummary.display}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 3 }}>
            {stats.draftRevCount} voucher{stats.draftRevCount === 1 ? "" : "s"} · {stats.openFlags} contract flag{stats.openFlags === 1 ? "" : "s"}
          </div>
        </div>

        <div className="metric-cell" style={{ background: "var(--bg-muted)" }}>
          <div
            className="font-mono"
            style={{ fontSize: 10.5, letterSpacing: "0.08em", color: "var(--ink-muted)" }}
          >
            APP AI INFERENCE COST
          </div>
          <div
            className="font-mono"
            style={{
              fontSize: 22,
              fontWeight: 600,
              marginTop: 6,
              color: "var(--akira)",
            }}
          >
            ₹0.00
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 3 }}>
            100% customer-side Claude MCP
          </div>
        </div>
      </section>

      {/* Underlined Editorial Filter Bar + Search */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
          borderBottom: "1px solid var(--border-warm)",
          marginBottom: 18,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            const count =
              f.key === "all"
                ? packets.length
                : packets.filter((p) => p.status === f.key).length;
            return (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                style={{
                  padding: "10px 12px",
                  border: "none",
                  borderBottom: active ? "2.5px solid var(--akira)" : "2.5px solid transparent",
                  background: "transparent",
                  fontSize: 13.5,
                  fontWeight: active ? 600 : 400,
                  color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                  marginBottom: -1,
                }}
              >
                {f.label}{" "}
                <span className="font-mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ position: "relative", minWidth: 260, marginBottom: 8 }}>
          <Search
            size={14}
            color="var(--ink-muted)"
            style={{
              position: "absolute",
              left: 10,
              top: "50%",
              transform: "translateY(-50%)",
              pointerEvents: "none",
            }}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter vendor, roaster, item…"
            style={{ width: "100%", paddingLeft: 32, paddingTop: 6, paddingBottom: 6 }}
          />
        </div>
      </div>

      {/* Horizontal Ledger Table */}
      {loading ? (
        <div className="sheet" style={{ padding: 48, textAlign: "center", color: "var(--ink-muted)" }}>
          Loading café spend ledger…
        </div>
      ) : filtered.length === 0 ? (
        <div className="sheet" style={{ padding: 48, textAlign: "center" }}>
          <p className="font-serif" style={{ fontSize: 22, margin: "0 0 6px" }}>
            No matching spend vouchers
          </p>
          <p style={{ margin: 0, color: "var(--ink-secondary)", fontSize: 14 }}>
            Ask Claude to parse a vendor invoice via MCP, or create a voucher manually.
          </p>
        </div>
      ) : (
        <div
          className="sheet"
          style={{
            borderTop: "1.5px solid var(--ink-primary)",
            overflow: "hidden",
          }}
        >
          <div className="ledger-head">
            <span>Status / ID</span>
            <span>Vendor &amp; Spend Voucher</span>
            <span>Cost Center</span>
            <span style={{ textAlign: "right" }}>Amount</span>
            <span style={{ textAlign: "right" }}>Actions</span>
          </div>

          <div>
            {filtered.map((pkt) => (
              <div key={pkt.id} className="ledger-row">
                {/* Col 1: Seal + ID */}
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6 }}>
                  <span className={`stamp stamp-${pkt.status}`}>
                    {statusLabel(pkt.status)}
                  </span>
                  <span
                    className="font-mono"
                    style={{ fontSize: 11, color: "var(--ink-muted)" }}
                  >
                    {pkt.id.toUpperCase()}
                  </span>
                </div>

                {/* Col 2: Title, Vendor, Flags, Comment */}
                <div>
                  <div
                    onClick={() => onEditPacket(pkt.id)}
                    className="font-serif"
                    style={{
                      fontSize: 18,
                      fontWeight: 500,
                      lineHeight: 1.25,
                      cursor: "pointer",
                    }}
                  >
                    {pkt.title}
                  </div>

                  <div
                    style={{
                      marginTop: 4,
                      fontSize: 13,
                      color: "var(--ink-secondary)",
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "4px 12px",
                    }}
                  >
                    <strong style={{ color: "var(--ink-primary)", fontWeight: 500 }}>
                      {pkt.vendor_name}
                    </strong>
                    <span>· {pkt.payment_terms}</span>
                    <span>· {pkt.line_items.length} item{pkt.line_items.length === 1 ? "" : "s"}</span>
                  </div>

                  {pkt.flags.length > 0 && (
                    <div
                      style={{
                        marginTop: 6,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12,
                        color: "var(--akira)",
                        background: "var(--akira-soft)",
                        padding: "2px 8px",
                        borderRadius: 2,
                        borderLeft: "2px solid var(--akira)",
                        maxWidth: "100%",
                      }}
                    >
                      <AlertTriangle size={12} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{pkt.flags[0]}</span>
                      {pkt.flags.length > 1 && (
                        <span className="font-mono" style={{ fontSize: 10.5, flexShrink: 0 }}>
                          +{pkt.flags.length - 1} more
                        </span>
                      )}
                    </div>
                  )}

                  {pkt.approver_comment && (
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 12.5,
                        color: "var(--ink-secondary)",
                        borderLeft: "2px solid var(--border-strong)",
                        paddingLeft: 8,
                      }}
                    >
                      <strong style={{ color: "var(--ink-primary)" }}>
                        {pkt.approver_name || "Partner"}:
                      </strong>{" "}
                      “{pkt.approver_comment}”
                    </div>
                  )}
                </div>

                {/* Col 3: Cost center + Due */}
                <div>
                  <div
                    className="font-mono"
                    style={{
                      fontSize: 11.5,
                      color: "var(--ink-primary)",
                      background: "var(--bg-muted)",
                      display: "inline-block",
                      padding: "3px 7px",
                      borderRadius: 2,
                    }}
                  >
                    {pkt.cost_center}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 5 }}>
                    {pkt.due_date ? `Due ${pkt.due_date}` : `Updated ${formatDateTime(pkt.updated_at)}`}
                  </div>
                </div>

                {/* Col 4: Total */}
                <div className="ledger-amount" style={{ textAlign: "right" }}>
                  <div className="font-mono" style={{ fontSize: 16, fontWeight: 600 }}>
                    {formatMoney(pkt.total_amount, pkt.currency)}
                  </div>
                  <div className="font-mono" style={{ fontSize: 11, color: "var(--ink-muted)", marginTop: 2 }}>
                    incl. tax {formatMoney(pkt.tax_amount, pkt.currency)}
                  </div>
                </div>

                {/* Col 5: Actions */}
                <div
                  className="ledger-actions"
                  style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6 }}
                >
                  <button
                    className="btn"
                    style={{ padding: "6px 9px" }}
                    onClick={() => copyApproverLink(pkt)}
                    title="Copy external partner sign-off link"
                  >
                    {copiedId === pkt.id ? (
                      <Check size={13} color="var(--ok-text)" />
                    ) : (
                      <Copy size={13} />
                    )}
                    <span style={{ fontSize: 12 }}>{copiedId === pkt.id ? "Copied" : "Link"}</span>
                  </button>

                  <button
                    className="btn"
                    style={{ padding: "6px 9px" }}
                    onClick={() => onOpenApprover(pkt.public_token)}
                    title="Open partner sign-off view"
                  >
                    <ExternalLink size={13} />
                    <span style={{ fontSize: 12 }}>Sign-Off</span>
                  </button>

                  <button
                    className="btn btn-akira"
                    style={{ padding: "6px 10px" }}
                    onClick={() => onEditPacket(pkt.id)}
                  >
                    <span style={{ fontSize: 12 }}>Edit</span>
                    <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
