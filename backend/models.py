from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional
from uuid import uuid4

from pydantic import BaseModel, Field


PacketStatus = Literal["draft", "pending_approval", "approved", "changes_requested"]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def short_id(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex[:8]}"


class LineItemInput(BaseModel):
    id: Optional[str] = None
    description: str
    quantity: float = 1.0
    unit_price: float = 0.0
    total: Optional[float] = None


class LineItem(BaseModel):
    id: str
    description: str
    quantity: float
    unit_price: float
    total: float


class AuditEvent(BaseModel):
    id: str
    actor: str
    action: str
    note: Optional[str] = None
    timestamp: str


class ApprovalPacket(BaseModel):
    id: str
    public_token: str
    title: str
    vendor_name: str
    vendor_email: Optional[str] = None
    currency: str = "INR"
    subtotal: float = 0.0
    tax_amount: float = 0.0
    total_amount: float = 0.0
    cost_center: str = "Beverage COGS"
    payment_terms: str = "Net 30"
    due_date: Optional[str] = None
    source_summary: Optional[str] = None
    flags: list[str] = Field(default_factory=list)
    internal_notes: Optional[str] = None
    status: PacketStatus = "draft"
    approver_name: Optional[str] = None
    approver_role: Optional[str] = "CFO / Founder"
    approver_comment: Optional[str] = None
    line_items: list[LineItem] = Field(default_factory=list)
    audit_log: list[AuditEvent] = Field(default_factory=list)
    created_at: str
    updated_at: str


class CreatePacketPayload(BaseModel):
    title: str
    vendor_name: str
    vendor_email: Optional[str] = None
    currency: str = "INR"
    tax_amount: float = 0.0
    cost_center: str = "Beverage COGS"
    payment_terms: str = "Net 30"
    due_date: Optional[str] = None
    source_summary: Optional[str] = None
    flags: list[str] = Field(default_factory=list)
    internal_notes: Optional[str] = None
    status: PacketStatus = "draft"
    approver_role: Optional[str] = "CFO / Founder"
    line_items: list[LineItemInput] = Field(default_factory=list)
    actor: str = "Workspace User"


class UpdatePacketPayload(BaseModel):
    title: Optional[str] = None
    vendor_name: Optional[str] = None
    vendor_email: Optional[str] = None
    currency: Optional[str] = None
    tax_amount: Optional[float] = None
    cost_center: Optional[str] = None
    payment_terms: Optional[str] = None
    due_date: Optional[str] = None
    source_summary: Optional[str] = None
    flags: Optional[list[str]] = None
    internal_notes: Optional[str] = None
    status: Optional[PacketStatus] = None
    approver_role: Optional[str] = None
    line_items: Optional[list[LineItemInput]] = None
    actor: str = "Workspace User"
    audit_note: Optional[str] = None


class ApproverDecisionPayload(BaseModel):
    decision: Literal["approved", "changes_requested"]
    approver_name: str
    approver_comment: Optional[str] = None


def normalize_line_items(items: list[LineItemInput]) -> tuple[list[LineItem], float]:
    normalized: list[LineItem] = []
    subtotal = 0.0
    for item in items:
        qty = float(item.quantity or 0.0)
        unit = float(item.unit_price or 0.0)
        line_total = round(qty * unit, 2) if item.total is None else round(float(item.total), 2)
        subtotal += line_total
        normalized.append(
            LineItem(
                id=item.id or short_id("li"),
                description=item.description.strip(),
                quantity=qty,
                unit_price=unit,
                total=line_total,
            )
        )
    return normalized, round(subtotal, 2)
