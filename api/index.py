from __future__ import annotations

import sys
from pathlib import Path
from typing import Optional

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend import db
from backend.mcp import mcp_router
from backend.models import (
    ApprovalPacket,
    ApproverDecisionPayload,
    CreatePacketPayload,
    UpdatePacketPayload,
)

app = FastAPI(title="ClearSign API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Mcp-Session-Id"],
)

app.include_router(mcp_router)


@app.api_route("/.well-known/{path:path}", methods=["GET", "POST", "OPTIONS"])
def well_known_not_found(path: str):
    # Return clean JSON 404 for Claude Connector OAuth discovery probes (no OAuth required)
    return JSONResponse(status_code=404, content={"error": "not_found", "path": path})


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "service": "clearsign",
        "ai_inside": False,
        "storage": db.storage_backend_name(),
    }


@app.get("/api/packets", response_model=list[ApprovalPacket])
def list_packets(status: Optional[str] = None):
    return db.list_packets(status=status)


@app.post("/api/packets", response_model=ApprovalPacket)
def create_packet(payload: CreatePacketPayload):
    return db.create_packet(payload)


@app.get("/api/packets/{packet_id}", response_model=ApprovalPacket)
def get_packet(packet_id: str):
    pkt = db.get_packet(packet_id)
    if not pkt:
        raise HTTPException(status_code=404, detail="Packet not found")
    return pkt


@app.patch("/api/packets/{packet_id}", response_model=ApprovalPacket)
def update_packet(packet_id: str, payload: UpdatePacketPayload):
    pkt = db.update_packet(packet_id, payload)
    if not pkt:
        raise HTTPException(status_code=404, detail="Packet not found")
    return pkt


@app.delete("/api/packets/{packet_id}")
def delete_packet(packet_id: str):
    if not db.delete_packet(packet_id):
        raise HTTPException(status_code=404, detail="Packet not found")
    return {"deleted": True}


@app.get("/api/approve/{token}", response_model=ApprovalPacket)
def get_public_packet(token: str):
    pkt = db.get_packet_by_token(token)
    if not pkt:
        raise HTTPException(status_code=404, detail="Approval link not found")
    return pkt


@app.post("/api/approve/{token}/decide", response_model=ApprovalPacket)
def decide_public_packet(token: str, payload: ApproverDecisionPayload):
    pkt = db.decide_packet_by_token(token, payload)
    if not pkt:
        raise HTTPException(status_code=404, detail="Approval link not found")
    return pkt


@app.post("/api/reset-demo", response_model=list[ApprovalPacket])
def reset_demo():
    return db.reset_demo_data()
