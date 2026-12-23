import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Plus,
  Send,
  Trash2,
} from "lucide-react";
import type { ApprovalPacket, LineItemInput, PacketStatus } from "../types";
import { api, formatDateTime, formatMoney, statusLabel } from "../api";

interface PacketEditorProps {
  packet: ApprovalPacket | null;
  onBack: () => void;
  onSaved: (pkt: ApprovalPacket) => void;
  onDeleted: (id: string) => void;
  onOpenApprover: (token: string) => void;
}

const CURRENCIES = ["INR", "USD", "SGD", "EUR", "GBP", "AUD"];

const COST_CENTERS = [
  "Beverage COGS",
  "Dairy & Pantry",
  "Packaging & Takeaway",
  "Equipment & Ops",
  "Rent & Utilities",
  "Marketing",
  "Operations",
];

export function PacketEditor({
  packet,
  onBack,
  onSaved,
  onDeleted,
  onOpenApprover,
}: PacketEditorProps) {
  const isNew = packet === null;

  const [title, setTitle] = useState(packet?.title ?? "");
  const [vendorName, setVendorName] = useState(packet?.vendor_name ?? "");
  const [vendorEmail, setVendorEmail] = useState(packet?.vendor_email ?? "");
  const [currency, setCurrency] = useState(packet?.currency ?? "INR");
  const [costCenter, setCostCenter] = useState(packet?.cost_center ?? "Beverage COGS");
  const [paymentTerms, setPaymentTerms] = useState(packet?.payment_terms ?? "Net 14");
  const [dueDate, setDueDate] = useState(packet?.due_date ?? "");
  const [approverRole, setApproverRole] = useState(
    packet?.approver_role ?? "Co-Founder / Managing Partner"
  );
  const [taxAmount, setTaxAmount] = useState<string>(String(packet?.tax_amount ?? 0));
  const [internalNotes, setInternalNotes] = useState(packet?.internal_notes ?? "");
  const [sourceSummary, setSourceSummary] = useState(
    packet?.source_summary ?? (isNew ? "Created manually in ClearSign" : "")
  );
  const [flags, setFlags] = useState<string[]>(packet?.flags ?? []);
  const [newFlag, setNewFlag] = useState("");
  const [lineItems, setLineItems] = useState<LineItemInput[]>(
    packet?.line_items.length
      ? packet.line_items.map((l) => ({
          id: l.id,
          description: l.description,
          quantity: l.quantity,
          unit_price: l.unit_price,
        }))
      : [{ description: "", quantity: 1, unit_price: 0 }]
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const subtotal = useMemo(() => {
    return lineItems.reduce(
      (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0),
      0
    );
  }, [lineItems]);

  const grandTotal = useMemo(() => {
    return subtotal + (Number(taxAmount) || 0);
  }, [subtotal, taxAmount]);

  const updateItem = (idx: number, patch: Partial<LineItemInput>) => {
    setLineItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const addItem = () => {
    setLineItems((prev) => [...prev, { description: "", quantity: 1, unit_price: 0 }]);
  };

  const removeItem = (idx: number) => {
    setLineItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const addFlag = () => {
    const trimmed = newFlag.trim();
    if (!trimmed) return;
    setFlags((prev) => [...prev, trimmed]);
    setNewFlag("");
  };

  const removeFlag = (idx: number) => {
    setFlags((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (nextStatus?: PacketStatus) => {
    setError(null);
    setSavedNotice(null);
    if (!title.trim() || !vendorName.trim()) {
      setError("Title and vendor name are required.");
      return;
    }
    const cleanItems = lineItems.filter((i) => i.description.trim().length > 0);
    if (cleanItems.length === 0) {
      setError("Add at least one line item with a description.");
      return;
    }

    setSaving(true);
    try {
      const common = {
        title: title.trim(),
        vendor_name: vendorName.trim(),
        vendor_email: vendorEmail.trim() || null,
        currency,
        tax_amount: Number(taxAmount) || 0,
        cost_center: costCenter,
        payment_terms: paymentTerms.trim() || "Net 14",
        due_date: dueDate || null,
        source_summary: sourceSummary.trim() || null,
        flags,
        internal_notes: internalNotes.trim() || null,
        approver_role: approverRole.trim() || "Co-Founder / Managing Partner",
        line_items: cleanItems.map((i) => ({
          id: i.id,
          description: i.description.trim(),
          quantity: Number(i.quantity) || 1,
          unit_price: Number(i.unit_price) || 0,
        })),
      };

      let saved: ApprovalPacket;
      if (isNew) {
        saved = await api.createPacket({
          ...common,
          status: nextStatus ?? "pending_approval",
          actor: "Cafe Ops Manager",
        });
      } else {
        saved = await api.updatePacket(packet.id, {
          ...common,
          status: nextStatus,
          actor: "Cafe Ops Manager",
          audit_note:
            nextStatus === "pending_approval"
              ? "Edited & published approval link"
              : "Edited spend voucher details",
        });
      }
      onSaved(saved);
      setSavedNotice(
        nextStatus === "pending_approval"
          ? "Saved & published live approval link."
          : "Voucher changes saved."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save voucher");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!packet) return;
    setSaving(true);
    try {
      await api.deletePacket(packet.id);
      onDeleted(packet.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete voucher");
      setSaving(false);
    }
  };

  const publicUrl = packet ? `${window.location.origin}/approve/${packet.public_token}` : "";

  const copyPublicUrl = () => {
    if (!publicUrl) return;
    navigator.clipboard.writeText(publicUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const currencyList = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];
  const costCenterList = COST_CENTERS.includes(costCenter)
    ? COST_CENTERS
    : [costCenter, ...COST_CENTERS];

  return (
    <main className="container" style={{ paddingTop: 26, paddingBottom: 64 }}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          paddingBottom: 16,
          borderBottom: "1px solid var(--ink-primary)",
          marginBottom: 22,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button className="btn" onClick={onBack}>
            <ArrowLeft size={14} />
            <span>Ledger</span>
          </button>
          {packet && (
            <>
              <span className={`stamp stamp-${packet.status}`}>
                {statusLabel(packet.status)}
              </span>
              <span className="font-mono" style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                {packet.id.toUpperCase()} · {currency}
              </span>
            </>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {packet && (
            <button className="btn" onClick={handleDelete} disabled={saving}>
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          )}
          <button
            className="btn"
            onClick={() => handleSave(isNew ? "draft" : undefined)}
            disabled={saving}
          >
            <span>{saving ? "Saving…" : isNew ? "Save Draft" : "Save Changes"}</span>
          </button>
          <button
            className="btn btn-akira"
            onClick={() => handleSave("pending_approval")}
            disabled={saving}
          >
            <Send size={14} />
            <span>
              {packet?.status === "pending_approval"
                ? "Update Live Link"
                : "Publish Approval Link"}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            marginBottom: 16,
            padding: "10px 14px",
            borderRadius: 3,
            background: "var(--akira-soft)",
            border: "1px solid var(--akira)",
            color: "var(--akira)",
            fontSize: 14,
          }}
        >
          {error}
        </div>
      )}

      {savedNotice && (
        <div
          style={{
            marginBottom: 16,
            padding: "10px 14px",
            borderRadius: 3,
            background: "var(--ok-bg)",
            border: "1px solid var(--ok-border)",
            color: "var(--ok-text)",
            fontSize: 14,
          }}
        >
          {savedNotice}
        </div>
      )}

      <div
        className="grid-2-col"
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.85fr) minmax(300px, 1fr)",
          gap: 22,
          alignItems: "start",
        }}
      >
        {/* Left Main Voucher Sheet */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
          <section
            className="sheet"
            style={{ padding: 22, borderTop: "3px solid var(--ink-primary)" }}
          >
            <div
              className="font-mono"
              style={{
                fontSize: 10.5,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: "var(--ink-muted)",
                marginBottom: 6,
              }}
            >
              Purchase &amp; Expense Voucher
            </div>
            <h2 style={{ margin: "0 0 16px", fontSize: 24 }}>
              {isNew ? "New Spend Voucher" : "Voucher Particulars"}
            </h2>

            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 14 }}>
              <div>
                <label
                  className="font-mono"
                  style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                >
                  Voucher Title
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Chikmagalur Winter Roast — 45 kg Bean Allocation"
                  style={{ width: "100%", fontWeight: 500 }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
                <div>
                  <label
                    className="font-mono"
                    style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                  >
                    Vendor / Roaster / Supplier
                  </label>
                  <input
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g. Kaveri Estate Roasters"
                    style={{ width: "100%" }}
                  />
                </div>
                <div>
                  <label
                    className="font-mono"
                    style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                  >
                    Vendor Billing Email
                  </label>
                  <input
                    value={vendorEmail}
                    onChange={(e) => setVendorEmail(e.target.value)}
                    placeholder="orders@supplier.in"
                    style={{ width: "100%" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
                <div>
                  <label
                    className="font-mono"
                    style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                  >
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    style={{ width: "100%" }}
                  >
                    {currencyList.map((c) => (
                      <option key={c} value={c}>
                        {c === "INR" ? "INR (₹)" : c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className="font-mono"
                    style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                  >
                    Cost Center
                  </label>
                  <select
                    value={costCenter}
                    onChange={(e) => setCostCenter(e.target.value)}
                    style={{ width: "100%" }}
                  >
                    {costCenterList.map((cc) => (
                      <option key={cc} value={cc}>
                        {cc}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className="font-mono"
                    style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                  >
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    style={{ width: "100%" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
                <div>
                  <label
                    className="font-mono"
                    style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                  >
                    Payment Terms
                  </label>
                  <input
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    placeholder="e.g. 50% advance, 50% on delivery"
                    style={{ width: "100%" }}
                  />
                </div>
                <div>
                  <label
                    className="font-mono"
                    style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                  >
                    Required Sign-Off Role
                  </label>
                  <input
                    value={approverRole}
                    onChange={(e) => setApproverRole(e.target.value)}
                    placeholder="Co-Founder / Managing Partner"
                    style={{ width: "100%" }}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Line Items Ledger */}
          <section className="sheet" style={{ padding: 22 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <h2 style={{ margin: 0, fontSize: 22 }}>Itemized Breakdown ({currency})</h2>
              <button className="btn" onClick={addItem}>
                <Plus size={14} />
                <span>Add Line</span>
              </button>
            </div>

            <div style={{ overflowX: "auto" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 520 }}>
                <div
                  className="font-mono"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "minmax(170px, 1fr) 72px 108px 116px 32px",
                    gap: 8,
                    fontSize: 10.5,
                    letterSpacing: "0.07em",
                    textTransform: "uppercase",
                    color: "var(--ink-muted)",
                    paddingBottom: 6,
                    borderBottom: "1px solid var(--ink-primary)",
                  }}
                >
                  <span>Item / Quantity Unit</span>
                  <span>Qty</span>
                  <span>Rate ({currency})</span>
                  <span style={{ textAlign: "right" }}>Line Total</span>
                  <span />
                </div>

                {lineItems.map((item, idx) => {
                  const lineTotal = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
                  return (
                    <div
                      key={item.id ?? idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "minmax(170px, 1fr) 72px 108px 116px 32px",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <input
                        value={item.description}
                        onChange={(e) => updateItem(idx, { description: e.target.value })}
                        placeholder="e.g. Single-Origin Washed Arabica (kg)"
                        style={{ width: "100%" }}
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                        className="font-mono"
                        style={{ width: "100%" }}
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.unit_price}
                        onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                        className="font-mono"
                        style={{ width: "100%" }}
                      />
                      <div
                        className="font-mono"
                        style={{ textAlign: "right", fontSize: 13.5, fontWeight: 500 }}
                      >
                        {formatMoney(lineTotal, currency)}
                      </div>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => removeItem(idx)}
                        disabled={lineItems.length <= 1}
                        title="Remove line item"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div
              style={{
                marginTop: 18,
                paddingTop: 14,
                borderTop: "1.5px solid var(--ink-primary)",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 24, fontSize: 14 }}>
                <span style={{ color: "var(--ink-secondary)" }}>Taxable Subtotal</span>
                <span className="font-mono" style={{ minWidth: 130, textAlign: "right" }}>
                  {formatMoney(subtotal, currency)}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 14 }}>
                <span style={{ color: "var(--ink-secondary)" }}>GST / Tax ({currency})</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={taxAmount}
                  onChange={(e) => setTaxAmount(e.target.value)}
                  className="font-mono"
                  style={{ width: 130, textAlign: "right" }}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 24,
                  fontSize: 18,
                  fontWeight: 600,
                  marginTop: 4,
                  paddingTop: 8,
                  borderTop: "1px solid var(--border-warm)",
                }}
              >
                <span>Net Payable ({currency})</span>
                <span
                  className="font-mono"
                  style={{ minWidth: 130, textAlign: "right", color: "var(--akira)" }}
                >
                  {formatMoney(grandTotal, currency)}
                </span>
              </div>
            </div>
          </section>

          {/* Flags & Context */}
          <section className="sheet" style={{ padding: 22 }}>
            <h2 style={{ margin: "0 0 12px", fontSize: 22 }}>Contract Flags &amp; Notes</h2>

            <div style={{ marginBottom: 16 }}>
              <label
                className="font-mono"
                style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 6, textTransform: "uppercase" }}
              >
                Flagged Clauses (Highlighted on Partner Sign-Off Sheet)
              </label>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}>
                {flags.map((flag, i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      padding: "7px 10px",
                      borderRadius: 2,
                      background: "var(--akira-soft)",
                      borderLeft: "3px solid var(--akira)",
                      color: "var(--akira)",
                      fontSize: 13.5,
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                      {flag}
                    </span>
                    <button
                      type="button"
                      className="btn"
                      style={{ padding: "3px 8px", fontSize: 11.5 }}
                      onClick={() => removeFlag(i)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  value={newFlag}
                  onChange={(e) => setNewFlag(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addFlag())}
                  placeholder="Add a clause flag (e.g. Lock-in penalty of ₹15,000)"
                  style={{ flex: 1 }}
                />
                <button className="btn" onClick={addFlag} type="button">
                  Add Flag
                </button>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}>
              <div>
                <label
                  className="font-mono"
                  style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                >
                  Source Reference
                </label>
                <input
                  value={sourceSummary}
                  onChange={(e) => setSourceSummary(e.target.value)}
                  placeholder="e.g. Parsed from WhatsApp PDF proforma via Claude"
                  style={{ width: "100%" }}
                />
              </div>
              <div>
                <label
                  className="font-mono"
                  style={{ display: "block", fontSize: 11, color: "var(--ink-secondary)", marginBottom: 5, textTransform: "uppercase" }}
                >
                  Internal Ops Notes
                </label>
                <textarea
                  rows={3}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Cup volume coverage, previous vendor quote comparison…"
                  style={{ width: "100%", resize: "vertical" }}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Sidebar */}
        <aside style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <div
            className="sheet"
            style={{ padding: 20, borderTop: "3px solid var(--akira)" }}
          >
            <div
              className="font-mono"
              style={{ fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--akira)" }}
            >
              External Sign-Off Link
            </div>
            <h3 style={{ margin: "6px 0 8px", fontSize: 21 }}>
              Send to {approverRole || "Partner"}
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: 13.5, color: "var(--ink-secondary)" }}>
              Works independently after the Claude chat closes—your partner sees the itemized
              voucher and signs off with zero login.
            </p>

            {packet ? (
              <>
                <div
                  className="font-mono"
                  style={{
                    fontSize: 11.5,
                    padding: "8px 10px",
                    borderRadius: 2,
                    background: "var(--bg-paper)",
                    border: "1px solid var(--border-warm)",
                    wordBreak: "break-all",
                    marginBottom: 10,
                  }}
                >
                  {publicUrl}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn" style={{ flex: 1 }} onClick={copyPublicUrl}>
                    {copiedLink ? <Check size={14} color="var(--ok-text)" /> : <Copy size={14} />}
                    <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                  </button>
                  <button
                    className="btn btn-akira"
                    style={{ flex: 1 }}
                    onClick={() => onOpenApprover(packet.public_token)}
                  >
                    <ExternalLink size={14} />
                    <span>Open Sheet</span>
                  </button>
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                Save or publish this voucher to mint its live approval link.
              </div>
            )}
          </div>

          <div className="sheet" style={{ padding: 20 }}>
            <h3 style={{ margin: "0 0 12px", fontSize: 19 }}>Audit Trail</h3>
            {!packet || packet.audit_log.length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
                Voucher events will appear here.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {packet.audit_log.map((evt) => (
                  <div
                    key={evt.id}
                    style={{
                      paddingLeft: 12,
                      borderLeft: "2px solid var(--border-strong)",
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 500 }}>
                      {evt.actor}{" "}
                      <span style={{ fontWeight: 400, color: "var(--ink-secondary)" }}>
                        · {evt.action.replace(/_/g, " ")}
                      </span>
                    </div>
                    {evt.note && (
                      <div style={{ fontSize: 12.5, color: "var(--ink-secondary)", marginTop: 2 }}>
                        {evt.note}
                      </div>
                    )}
                    <div className="font-mono" style={{ fontSize: 11, color: "var(--ink-muted)", marginTop: 3 }}>
                      {formatDateTime(evt.timestamp)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
