from __future__ import annotations

import json
import os
import sqlite3
import urllib.error
import urllib.request
from pathlib import Path
from typing import Optional

from backend.models import (
    ApprovalPacket,
    ApproverDecisionPayload,
    AuditEvent,
    CreatePacketPayload,
    LineItemInput,
    UpdatePacketPayload,
    normalize_line_items,
    short_id,
    utc_now_iso,
)

INDEX_KEY = "clearsign:v1:packet_ids"
PACKET_PREFIX = "clearsign:v1:packet:"
TOKEN_PREFIX = "clearsign:v1:token:"
SEEDED_KEY = "clearsign:v1:seeded"


def _upstash_config() -> tuple[Optional[str], Optional[str]]:
    url = os.getenv("UPSTASH_REDIS_REST_URL") or os.getenv("KV_REST_API_URL")
    token = os.getenv("UPSTASH_REDIS_REST_TOKEN") or os.getenv("KV_REST_API_TOKEN")
    if url and token:
        return url.rstrip("/"), token
    return None, None


class UpstashStore:
    """Zero-dependency Upstash Redis REST storage for Vercel serverless."""

    def __init__(self, url: str, token: str) -> None:
        self.url = url
        self.token = token

    def _pipeline(self, commands: list[list[str]]) -> list:
        req = urllib.request.Request(
            f"{self.url}/pipeline",
            data=json.dumps(commands).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
        return [entry.get("result") for entry in raw]

    def list_packets(self) -> list[ApprovalPacket]:
        ids_raw = self._pipeline([["LRANGE", INDEX_KEY, "0", "-1"]])[0] or []
        if not ids_raw:
            seeded = self._pipeline([["GET", SEEDED_KEY]])[0]
            if not seeded:
                return []
        if not ids_raw:
            return []
        cmds = [["GET", f"{PACKET_PREFIX}{pid}"] for pid in ids_raw]
        results = self._pipeline(cmds)
        packets: list[ApprovalPacket] = []
        for raw in results:
            if raw:
                packets.append(ApprovalPacket.model_validate_json(raw))
        packets.sort(key=lambda p: p.updated_at, reverse=True)
        return packets

    def is_seeded(self) -> bool:
        return bool(self._pipeline([["GET", SEEDED_KEY]])[0])

    def mark_seeded(self) -> None:
        self._pipeline([["SET", SEEDED_KEY, "1"]])

    def get_packet(self, packet_id: str) -> Optional[ApprovalPacket]:
        raw = self._pipeline([["GET", f"{PACKET_PREFIX}{packet_id}"]])[0]
        if not raw:
            return None
        return ApprovalPacket.model_validate_json(raw)

    def get_by_token(self, token: str) -> Optional[ApprovalPacket]:
        pid = self._pipeline([["GET", f"{TOKEN_PREFIX}{token}"]])[0]
        if not pid:
            return None
        return self.get_packet(pid)

    def save_packet(self, packet: ApprovalPacket, is_new: bool = False) -> None:
        cmds: list[list[str]] = [
            ["SET", f"{PACKET_PREFIX}{packet.id}", packet.model_dump_json()],
            ["SET", f"{TOKEN_PREFIX}{packet.public_token}", packet.id],
        ]
        if is_new:
            cmds.append(["LPUSH", INDEX_KEY, packet.id])
        self._pipeline(cmds)

    def delete_packet(self, packet_id: str) -> bool:
        existing = self.get_packet(packet_id)
        if not existing:
            return False
        self._pipeline(
            [
                ["DEL", f"{PACKET_PREFIX}{packet_id}"],
                ["DEL", f"{TOKEN_PREFIX}{existing.public_token}"],
                ["LREM", INDEX_KEY, "0", packet_id],
            ]
        )
        return True

    def clear_all(self) -> None:
        ids_raw = self._pipeline([["LRANGE", INDEX_KEY, "0", "-1"]])[0] or []
        cmds: list[list[str]] = [["DEL", INDEX_KEY], ["DEL", SEEDED_KEY]]
        for pid in ids_raw:
            pkt = self.get_packet(pid)
            cmds.append(["DEL", f"{PACKET_PREFIX}{pid}"])
            if pkt:
                cmds.append(["DEL", f"{TOKEN_PREFIX}{pkt.public_token}"])
        self._pipeline(cmds)


class SqliteStore:
    """Local SQLite fallback for instant local dev & testing."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._init_db()

    def _conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self) -> None:
        with self._conn() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS packets (
                    id TEXT PRIMARY KEY,
                    public_token TEXT UNIQUE NOT NULL,
                    payload TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS meta (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
                """
            )

    def is_seeded(self) -> bool:
        with self._conn() as conn:
            row = conn.execute("SELECT value FROM meta WHERE key = 'seeded'").fetchone()
            return row is not None

    def mark_seeded(self) -> None:
        with self._conn() as conn:
            conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1')")

    def list_packets(self) -> list[ApprovalPacket]:
        with self._conn() as conn:
            rows = conn.execute(
                "SELECT payload FROM packets ORDER BY updated_at DESC"
            ).fetchall()
        return [ApprovalPacket.model_validate_json(r["payload"]) for r in rows]

    def get_packet(self, packet_id: str) -> Optional[ApprovalPacket]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT payload FROM packets WHERE id = ?", (packet_id,)
            ).fetchone()
        return ApprovalPacket.model_validate_json(row["payload"]) if row else None

    def get_by_token(self, token: str) -> Optional[ApprovalPacket]:
        with self._conn() as conn:
            row = conn.execute(
                "SELECT payload FROM packets WHERE public_token = ?", (token,)
            ).fetchone()
        return ApprovalPacket.model_validate_json(row["payload"]) if row else None

    def save_packet(self, packet: ApprovalPacket, is_new: bool = False) -> None:
        with self._conn() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO packets (id, public_token, payload, updated_at)
                VALUES (?, ?, ?, ?)
                """,
                (packet.id, packet.public_token, packet.model_dump_json(), packet.updated_at),
            )

    def delete_packet(self, packet_id: str) -> bool:
        with self._conn() as conn:
            cur = conn.execute("DELETE FROM packets WHERE id = ?", (packet_id,))
            return cur.rowcount > 0

    def clear_all(self) -> None:
        with self._conn() as conn:
            conn.execute("DELETE FROM packets")
            conn.execute("DELETE FROM meta WHERE key = 'seeded'")


def _get_store():
    url, token = _upstash_config()
    if url and token:
        return UpstashStore(url, token)
    default_db = (
        "/tmp/clearsign_local.db"
        if os.getenv("VERCEL")
        else str(Path(__file__).resolve().parent.parent / "clearsign_local.db")
    )
    return SqliteStore(os.getenv("CLEARSIGN_DB_PATH", default_db))


def storage_backend_name() -> str:
    url, token = _upstash_config()
    if url and token:
        return "upstash_redis"
    return "sqlite_ephemeral" if os.getenv("VERCEL") else "sqlite_local"


def ensure_seeded() -> None:
    store = _get_store()
    if store.is_seeded():
        return
    seed_samples = [
        CreatePacketPayload(
            title="Chikmagalur Winter Roast — 45 kg Bean Allocation",
            vendor_name="Kaveri Estate Roasters, Chikmagalur",
            vendor_email="orders@kaveriroasters.in",
            currency="INR",
            tax_amount=1940.0,
            cost_center="Beverage COGS",
            payment_terms="100% advance NEFT prior to roast dispatch",
            due_date="2026-01-08",
            source_summary="Parsed from WhatsApp PDF proforma #KER-2026-041 via Claude",
            flags=[
                "MOQ volume discount (8%) not applied on micro-lot line",
                "100% advance requested instead of standard Net 14",
            ],
            internal_notes="Covers ~2,200 espresso & pour-over cups for January menu.",
            status="pending_approval",
            approver_role="Co-Founder / Managing Partner",
            actor="Claude (via MCP)",
            line_items=[
                LineItemInput(description="Single-Origin Washed Arabica (Attikan Estate, kg)", quantity=25, unit_price=850.0),
                LineItemInput(description="House Espresso Blend 80/20 (kg)", quantity=15, unit_price=720.0),
                LineItemInput(description="Anaerobic Honey Micro-Lot (kg)", quantity=5, unit_price=1350.0),
            ],
        ),
        CreatePacketPayload(
            title="2-Group Espresso Machine Lease & Burr Calibration",
            vendor_name="BrewTech Commercial Services, Bengaluru",
            vendor_email="billing@brewtech.in",
            currency="INR",
            tax_amount=4086.0,
            cost_center="Equipment & Ops",
            payment_terms="Monthly auto-debit on 5th",
            due_date="2026-01-05",
            source_summary="Extracted from service & rental agreement email via Claude",
            flags=["6-month lock-in clause carries ₹15,000 early exit fee"],
            internal_notes="Monthly rental for La Marzocco Linea Classic 2G + grinder service.",
            status="changes_requested",
            approver_role="Co-Founder",
            actor="Claude (via MCP)",
            line_items=[
                LineItemInput(description="2-Group Commercial Espresso Machine Monthly Lease", quantity=1, unit_price=18500.0),
                LineItemInput(description="Grinder Burr Alignment & Group Gasket Service", quantity=1, unit_price=4200.0),
            ],
        ),
        CreatePacketPayload(
            title="Custom Kraft Cups & Cold Brew PET Packaging (5,500 Units)",
            vendor_name="PackCraft Eco Solutions, Mumbai",
            vendor_email="ar@packcraft.co.in",
            currency="INR",
            tax_amount=3357.0,
            cost_center="Packaging & Takeaway",
            payment_terms="50% advance, 50% on delivery",
            due_date="2026-01-12",
            source_summary="Parsed from supplier quotation #PC-8891 via Claude",
            flags=[],
            internal_notes="Unit cup cost lands at ₹3.40–₹4.10/pc; within target takeaway COGS.",
            status="approved",
            approver_role="Managing Partner",
            actor="Claude (via MCP)",
            line_items=[
                LineItemInput(description="Double-Wall Kraft 8oz Hot Cups + Sip Lids", quantity=3000, unit_price=3.4),
                LineItemInput(description="Double-Wall Kraft 12oz Hot Cups + Sip Lids", quantity=1000, unit_price=4.1),
                LineItemInput(description="Clear PET Cold Coffee Cups 350ml + Flat Lids", quantity=1500, unit_price=2.9),
            ],
        ),
        CreatePacketPayload(
            title="Daily Milk & Barista Oat Supply — January Standing Order",
            vendor_name="Nandini Institutional Dairy & Alt-Milk",
            vendor_email="supply@nandinidist.in",
            currency="INR",
            tax_amount=0.0,
            cost_center="Dairy & Pantry",
            payment_terms="Bi-weekly settlement (15th & 30th)",
            due_date="2026-01-15",
            source_summary="Parsed from monthly rate sheet photo via Claude",
            flags=["Commercial full-cream milk rate up ₹2/L vs December bill"],
            internal_notes="30 litres/day dairy estimate + 120L oat milk buffer.",
            status="draft",
            approver_role="Cafe Manager / Partner",
            actor="Claude (via MCP)",
            line_items=[
                LineItemInput(description="Full-Cream Commercial Milk (30L/day × 30 days, Litres)", quantity=900, unit_price=64.0),
                LineItemInput(description="Barista Oat Beverage 1L Tetra Pack (Units)", quantity=120, unit_price=215.0),
            ],
        ),
    ]

    created: list[ApprovalPacket] = []
    for sample in seed_samples:
        pkt = create_packet(sample)
        created.append(pkt)

    if len(created) >= 3:
        decide_packet_by_token(
            created[1].public_token,
            ApproverDecisionPayload(
                decision="changes_requested",
                approver_name="Rohan Mehta (Co-Founder)",
                approver_comment="Ask BrewTech to remove the ₹15,000 lock-in penalty and include RO filter check.",
            ),
        )
        decide_packet_by_token(
            created[2].public_token,
            ApproverDecisionPayload(
                decision="approved",
                approver_name="Ananya Iyer (Managing Partner)",
                approver_comment="Matches Q4 packaging benchmark. Release 50% advance.",
            ),
        )

    store.mark_seeded()


def list_packets(status: Optional[str] = None) -> list[ApprovalPacket]:
    ensure_seeded()
    packets = _get_store().list_packets()
    if status and status != "all":
        packets = [p for p in packets if p.status == status]
    return packets


def get_packet(packet_id: str) -> Optional[ApprovalPacket]:
    ensure_seeded()
    return _get_store().get_packet(packet_id)


def get_packet_by_token(token: str) -> Optional[ApprovalPacket]:
    ensure_seeded()
    return _get_store().get_by_token(token)


def create_packet(payload: CreatePacketPayload) -> ApprovalPacket:
    store = _get_store()
    now = utc_now_iso()
    items, subtotal = normalize_line_items(payload.line_items)
    tax = round(float(payload.tax_amount or 0.0), 2)
    total = round(subtotal + tax, 2)

    packet = ApprovalPacket(
        id=short_id("pkt"),
        public_token=short_id("cs"),
        title=payload.title.strip(),
        vendor_name=payload.vendor_name.strip(),
        vendor_email=payload.vendor_email,
        currency=(payload.currency or "INR").upper().strip(),
        subtotal=subtotal,
        tax_amount=tax,
        total_amount=total,
        cost_center=payload.cost_center.strip() or "Beverage COGS",
        payment_terms=payload.payment_terms.strip() or "Net 30",
        due_date=payload.due_date,
        source_summary=payload.source_summary,
        flags=[f.strip() for f in payload.flags if f and f.strip()],
        internal_notes=payload.internal_notes,
        status=payload.status,
        approver_role=payload.approver_role or "Co-Founder / Partner",
        line_items=items,
        audit_log=[
            AuditEvent(
                id=short_id("evt"),
                actor=payload.actor,
                action="created",
                note=f"Packet created with {len(items)} line item(s) totaling {(payload.currency or 'INR').upper()} {total:,.2f}",
                timestamp=now,
            )
        ],
        created_at=now,
        updated_at=now,
    )
    store.save_packet(packet, is_new=True)
    return packet


def update_packet(packet_id: str, payload: UpdatePacketPayload) -> Optional[ApprovalPacket]:
    store = _get_store()
    existing = store.get_packet(packet_id)
    if not existing:
        return None

    now = utc_now_iso()
    data = existing.model_dump()

    for field in (
        "title",
        "vendor_name",
        "vendor_email",
        "currency",
        "cost_center",
        "payment_terms",
        "due_date",
        "source_summary",
        "internal_notes",
        "approver_role",
    ):
        val = getattr(payload, field)
        if val is not None:
            data[field] = val.upper().strip() if field == "currency" else val

    if payload.flags is not None:
        data["flags"] = [f.strip() for f in payload.flags if f and f.strip()]

    if payload.line_items is not None:
        items, subtotal = normalize_line_items(payload.line_items)
        data["line_items"] = [i.model_dump() for i in items]
        data["subtotal"] = subtotal
    else:
        subtotal = float(data["subtotal"])

    tax = round(float(payload.tax_amount), 2) if payload.tax_amount is not None else float(data["tax_amount"])
    data["tax_amount"] = tax
    data["total_amount"] = round(subtotal + tax, 2)

    action_name = "edited"
    if payload.status is not None and payload.status != existing.status:
        data["status"] = payload.status
        action_name = "published" if payload.status == "pending_approval" else f"status_{payload.status}"

    note = payload.audit_note or (
        "Published live approval link"
        if action_name == "published"
        else "Updated spend packet details"
    )
    audit = list(existing.audit_log)
    audit.insert(
        0,
        AuditEvent(
            id=short_id("evt"),
            actor=payload.actor,
            action=action_name,
            note=note,
            timestamp=now,
        ),
    )
    data["audit_log"] = [a.model_dump() for a in audit]
    data["updated_at"] = now

    updated = ApprovalPacket.model_validate(data)
    store.save_packet(updated, is_new=False)
    return updated


def decide_packet_by_token(
    token: str, payload: ApproverDecisionPayload
) -> Optional[ApprovalPacket]:
    store = _get_store()
    existing = store.get_by_token(token)
    if not existing:
        return None

    now = utc_now_iso()
    existing.status = payload.decision
    existing.approver_name = payload.approver_name.strip()
    existing.approver_comment = payload.approver_comment.strip() if payload.approver_comment else None
    existing.updated_at = now
    existing.audit_log.insert(
        0,
        AuditEvent(
            id=short_id("evt"),
            actor=existing.approver_name,
            action=payload.decision,
            note=existing.approver_comment or ("Approved spend request" if payload.decision == "approved" else "Requested changes"),
            timestamp=now,
        ),
    )
    store.save_packet(existing, is_new=False)
    return existing


def delete_packet(packet_id: str) -> bool:
    return _get_store().delete_packet(packet_id)


def reset_demo_data() -> list[ApprovalPacket]:
    _get_store().clear_all()
    ensure_seeded()
    return list_packets()
