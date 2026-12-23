from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse

from backend import db
from backend.models import CreatePacketPayload, LineItemInput, UpdatePacketPayload

mcp_router = APIRouter()

PROTOCOL_VERSION_LATEST = "2025-03-26"
SUPPORTED_VERSIONS = {"2025-03-26", "2024-11-05"}

TOOLS = [
    {
        "name": "create_approval_packet",
        "description": (
            "Create a new vendor quote, PO, or spend approval packet in ClearSign from data "
            "Claude extracted from a quote, invoice photo, PDF, or email. Returns the packet ID, "
            "an editor URL for the ops user to review/edit, and a shareable public approver URL."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "title": {"type": "string", "description": "Short descriptive title of the spend request"},
                "vendor_name": {"type": "string", "description": "Vendor or supplier legal/display name"},
                "vendor_email": {"type": "string", "description": "Vendor billing contact email if present"},
                "currency": {"type": "string", "description": "3-letter ISO currency code (default INR)", "default": "INR"},
                "tax_amount": {"type": "number", "description": "Total GST/tax amount in currency", "default": 0},
                "cost_center": {"type": "string", "description": "Department or spend bucket (e.g. Beverage COGS, Dairy & Pantry, Equipment & Ops, Packaging & Takeaway, Operations)", "default": "Beverage COGS"},
                "payment_terms": {"type": "string", "description": "Payment schedule or terms (e.g. Net 30, 50% upfront / 50% on delivery)", "default": "Net 30"},
                "due_date": {"type": "string", "description": "Payment or approval due date (YYYY-MM-DD)"},
                "source_summary": {"type": "string", "description": "Short note on what document/message Claude parsed"},
                "flags": {
                    "type": "array",
                    "items": {"type": "string"},
                    "description": "Risks, missing details, or unusual contract terms Claude noticed",
                },
                "internal_notes": {"type": "string", "description": "Optional internal context for the finance/ops reviewer"},
                "status": {
                    "type": "string",
                    "enum": ["draft", "pending_approval"],
                    "description": "Use 'pending_approval' to publish immediately or 'draft' for human review first",
                    "default": "pending_approval",
                },
                "approver_role": {"type": "string", "description": "Who should sign off (e.g. CFO, Founder, CTO)", "default": "CFO / Founder"},
                "line_items": {
                    "type": "array",
                    "description": "Structured line items extracted from the quote or invoice",
                    "items": {
                        "type": "object",
                        "properties": {
                            "description": {"type": "string"},
                            "quantity": {"type": "number", "default": 1},
                            "unit_price": {"type": "number"},
                        },
                        "required": ["description", "unit_price"],
                    },
                },
            },
            "required": ["title", "vendor_name", "line_items"],
        },
    },
    {
        "name": "update_approval_packet",
        "description": (
            "Update an existing ClearSign spend approval packet (e.g. revise line items, "
            "change cost center, payment terms, flags, or move status to pending_approval)."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "packet_id": {"type": "string", "description": "The packet ID (e.g. pkt_1234abcd)"},
                "title": {"type": "string"},
                "vendor_name": {"type": "string"},
                "vendor_email": {"type": "string"},
                "currency": {"type": "string"},
                "tax_amount": {"type": "number"},
                "cost_center": {"type": "string"},
                "payment_terms": {"type": "string"},
                "due_date": {"type": "string"},
                "flags": {"type": "array", "items": {"type": "string"}},
                "internal_notes": {"type": "string"},
                "status": {"type": "string", "enum": ["draft", "pending_approval"]},
                "line_items": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "description": {"type": "string"},
                            "quantity": {"type": "number", "default": 1},
                            "unit_price": {"type": "number"},
                        },
                        "required": ["description", "unit_price"],
                    },
                },
            },
            "required": ["packet_id"],
        },
    },
    {
        "name": "list_approval_packets",
        "description": "List spend approval packets in ClearSign, optionally filtered by status.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "status": {
                    "type": "string",
                    "enum": ["all", "draft", "pending_approval", "approved", "changes_requested"],
                    "default": "all",
                }
            },
        },
    },
    {
        "name": "get_approval_packet",
        "description": "Get full details, line items, and audit history for a specific ClearSign packet.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "packet_id": {"type": "string", "description": "Packet ID (e.g. pkt_1234abcd)"}
            },
            "required": ["packet_id"],
        },
    },
]


def _base_url(request: Request) -> str:
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "https"
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or "localhost:5173"
    return f"{proto}://{host}".rstrip("/")


def _tool_result(data: Any, is_error: bool = False) -> dict[str, Any]:
    text = data if isinstance(data, str) else json.dumps(data, indent=2)
    return {
        "content": [{"type": "text", "text": text}],
        "isError": is_error,
    }


def _call_tool(name: str, args: dict[str, Any], base_url: str) -> dict[str, Any]:
    if name == "create_approval_packet":
        raw_items = args.get("line_items") or []
        items = [
            LineItemInput(
                description=i["description"],
                quantity=float(i.get("quantity", 1)),
                unit_price=float(i["unit_price"]),
            )
            for i in raw_items
        ]
        payload = CreatePacketPayload(
            title=args["title"],
            vendor_name=args["vendor_name"],
            vendor_email=args.get("vendor_email"),
            currency=args.get("currency", "INR"),
            tax_amount=float(args.get("tax_amount", 0)),
            cost_center=args.get("cost_center", "Beverage COGS"),
            payment_terms=args.get("payment_terms", "Net 30"),
            due_date=args.get("due_date"),
            source_summary=args.get("source_summary") or "Submitted from Claude via ClearSign MCP",
            flags=args.get("flags") or [],
            internal_notes=args.get("internal_notes"),
            status=args.get("status", "pending_approval"),
            approver_role=args.get("approver_role", "CFO / Founder"),
            line_items=items,
            actor="Claude (via MCP)",
        )
        pkt = db.create_packet(payload)
        return _tool_result(
            {
                "message": "Spend approval packet created in ClearSign.",
                "packet_id": pkt.id,
                "status": pkt.status,
                "vendor_name": pkt.vendor_name,
                "total_amount": f"{pkt.currency} {pkt.total_amount:,.2f}",
                "edit_url": f"{base_url}/packets/{pkt.id}",
                "approver_url": f"{base_url}/approve/{pkt.public_token}",
            }
        )

    if name == "update_approval_packet":
        packet_id = args["packet_id"]
        line_items = None
        if "line_items" in args and args["line_items"] is not None:
            line_items = [
                LineItemInput(
                    description=i["description"],
                    quantity=float(i.get("quantity", 1)),
                    unit_price=float(i["unit_price"]),
                )
                for i in args["line_items"]
            ]
        payload = UpdatePacketPayload(
            title=args.get("title"),
            vendor_name=args.get("vendor_name"),
            vendor_email=args.get("vendor_email"),
            currency=args.get("currency"),
            tax_amount=float(args["tax_amount"]) if "tax_amount" in args and args["tax_amount"] is not None else None,
            cost_center=args.get("cost_center"),
            payment_terms=args.get("payment_terms"),
            due_date=args.get("due_date"),
            flags=args.get("flags"),
            internal_notes=args.get("internal_notes"),
            status=args.get("status"),
            line_items=line_items,
            actor="Claude (via MCP)",
            audit_note="Updated from Claude via MCP",
        )
        pkt = db.update_packet(packet_id, payload)
        if not pkt:
            return _tool_result({"error": f"Packet '{packet_id}' not found."}, is_error=True)
        return _tool_result(
            {
                "message": "Packet updated.",
                "packet_id": pkt.id,
                "status": pkt.status,
                "total_amount": f"{pkt.currency} {pkt.total_amount:,.2f}",
                "edit_url": f"{base_url}/packets/{pkt.id}",
                "approver_url": f"{base_url}/approve/{pkt.public_token}",
            }
        )

    if name == "list_approval_packets":
        status = args.get("status", "all")
        pkts = db.list_packets(status=status)
        summary = [
            {
                "packet_id": p.id,
                "title": p.title,
                "vendor_name": p.vendor_name,
                "total": f"{p.currency} {p.total_amount:,.2f}",
                "cost_center": p.cost_center,
                "status": p.status,
                "approver_name": p.approver_name,
                "approver_comment": p.approver_comment,
                "edit_url": f"{base_url}/packets/{p.id}",
                "approver_url": f"{base_url}/approve/{p.public_token}",
            }
            for p in pkts
        ]
        return _tool_result({"count": len(summary), "packets": summary})

    if name == "get_approval_packet":
        pkt = db.get_packet(args["packet_id"])
        if not pkt:
            return _tool_result({"error": f"Packet '{args['packet_id']}' not found."}, is_error=True)
        data = pkt.model_dump()
        data["edit_url"] = f"{base_url}/packets/{pkt.id}"
        data["approver_url"] = f"{base_url}/approve/{pkt.public_token}"
        return _tool_result(data)

    return _tool_result({"error": f"Unknown tool: {name}"}, is_error=True)


def _handle_rpc(msg: dict[str, Any], base_url: str) -> dict[str, Any] | None:
    req_id = msg.get("id")
    method = msg.get("method", "")
    params = msg.get("params") or {}

    # Notifications have no id and expect no JSON-RPC response body
    if req_id is None:
        return None

    if method == "initialize":
        client_ver = params.get("protocolVersion", PROTOCOL_VERSION_LATEST)
        negotiated = client_ver if client_ver in SUPPORTED_VERSIONS else PROTOCOL_VERSION_LATEST
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": negotiated,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": "clearsign-mcp", "version": "1.0.0"},
                "instructions": (
                    "ClearSign is a zero-AI B2B spend approval desk. When the user pastes a quote, "
                    "invoice, photo, or vendor email, extract the line items, currency, tax, payment "
                    "terms, and any financial/contract flags, then call create_approval_packet."
                ),
            },
        }

    if method == "ping":
        return {"jsonrpc": "2.0", "id": req_id, "result": {}}

    if method == "tools/list":
        return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}

    if method == "tools/call":
        tool_name = params.get("name", "")
        arguments = params.get("arguments") or {}
        try:
            res = _call_tool(tool_name, arguments, base_url)
            return {"jsonrpc": "2.0", "id": req_id, "result": res}
        except Exception as exc:
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": _tool_result({"error": str(exc)}, is_error=True),
            }

    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


@mcp_router.get("/mcp")
@mcp_router.get("/mcp/{workspace}")
@mcp_router.get("/api/mcp")
@mcp_router.get("/api/mcp/{workspace}")
async def mcp_get() -> Response:
    # Per Streamable HTTP MCP spec, return 405 when standalone GET SSE stream is not used
    return Response(status_code=405, headers={"Allow": "POST, DELETE"})


@mcp_router.delete("/mcp")
@mcp_router.delete("/mcp/{workspace}")
@mcp_router.delete("/api/mcp")
@mcp_router.delete("/api/mcp/{workspace}")
async def mcp_delete() -> Response:
    # Per Streamable HTTP MCP spec, acknowledge session termination cleanly
    return Response(status_code=204)


@mcp_router.post("/mcp")
@mcp_router.post("/mcp/{workspace}")
@mcp_router.post("/api/mcp")
@mcp_router.post("/api/mcp/{workspace}")
async def mcp_post(request: Request) -> Response:
    try:
        body = await request.json()
    except Exception:
        return JSONResponse(
            status_code=400,
            content={"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}},
        )

    base_url = _base_url(request)
    if isinstance(body, list):
        responses = [r for item in body if (r := _handle_rpc(item, base_url)) is not None]
        if not responses:
            return Response(status_code=202)
        return JSONResponse(content=responses)

    res = _handle_rpc(body, base_url)
    if res is None:
        return Response(status_code=202)
    return JSONResponse(content=res)
