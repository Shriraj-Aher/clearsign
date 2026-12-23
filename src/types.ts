export type PacketStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "changes_requested";

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export interface AuditEvent {
  id: string;
  actor: string;
  action: string;
  note?: string | null;
  timestamp: string;
}

export interface ApprovalPacket {
  id: string;
  public_token: string;
  title: string;
  vendor_name: string;
  vendor_email?: string | null;
  currency: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  cost_center: string;
  payment_terms: string;
  due_date?: string | null;
  source_summary?: string | null;
  flags: string[];
  internal_notes?: string | null;
  status: PacketStatus;
  approver_name?: string | null;
  approver_role?: string | null;
  approver_comment?: string | null;
  line_items: LineItem[];
  audit_log: AuditEvent[];
  created_at: string;
  updated_at: string;
}

export interface LineItemInput {
  id?: string;
  description: string;
  quantity: number;
  unit_price: number;
}

export interface CreatePacketInput {
  title: string;
  vendor_name: string;
  vendor_email?: string | null;
  currency: string;
  tax_amount: number;
  cost_center: string;
  payment_terms: string;
  due_date?: string | null;
  source_summary?: string | null;
  flags: string[];
  internal_notes?: string | null;
  status: PacketStatus;
  approver_role?: string | null;
  line_items: LineItemInput[];
  actor?: string;
}

export interface UpdatePacketInput extends Partial<CreatePacketInput> {
  audit_note?: string;
}
