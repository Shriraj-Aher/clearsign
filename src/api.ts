import type {
  ApprovalPacket,
  CreatePacketInput,
  UpdatePacketInput,
} from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () =>
    request<{ ok: boolean; service: string; ai_inside: boolean; storage: string }>(
      "/api/health"
    ),
  listPackets: (status?: string) => {
    const qs = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
    return request<ApprovalPacket[]>(`/api/packets${qs}`);
  },
  getPacket: (id: string) => request<ApprovalPacket>(`/api/packets/${id}`),
  createPacket: (payload: CreatePacketInput) =>
    request<ApprovalPacket>("/api/packets", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updatePacket: (id: string, payload: UpdatePacketInput) =>
    request<ApprovalPacket>(`/api/packets/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deletePacket: (id: string) =>
    request<{ deleted: boolean }>(`/api/packets/${id}`, { method: "DELETE" }),
  getPublicPacket: (token: string) =>
    request<ApprovalPacket>(`/api/approve/${token}`),
  decidePublicPacket: (
    token: string,
    body: {
      decision: "approved" | "changes_requested";
      approver_name: string;
      approver_comment?: string;
    }
  ) =>
    request<ApprovalPacket>(`/api/approve/${token}/decide`, {
      method: "POST",
      body: JSON.stringify(body),
    }),
  resetDemo: () =>
    request<ApprovalPacket[]>("/api/reset-demo", { method: "POST" }),
};

export function formatMoney(amount: number, currency = "INR"): string {
  const code = (currency || "INR").toUpperCase();
  const locale = code === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${code} ${(amount || 0).toFixed(2)}`;
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "pending_approval":
      return "Pending";
    case "approved":
      return "Approved";
    case "changes_requested":
      return "Revisions";
    default:
      return status;
  }
}

export function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
