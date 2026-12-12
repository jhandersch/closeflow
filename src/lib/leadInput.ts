import { isEmail, isUuid } from "./requestValidation";
import type { LeadSource, LeadStatus } from "@/types";

const LEAD_STATUSES = new Set<LeadStatus>(["new", "contacted", "proposal", "won", "lost"]);
const LEAD_SOURCES = new Set<LeadSource>(["website", "recommendation", "phone", "advertising", "other"]);
const ALLOWED_KEYS = new Set([
  "id",
  "entity_type",
  "name",
  "company",
  "status",
  "value",
  "notes",
  "source",
  "tags",
  "email",
  "phone",
  "address",
  "website",
  "next_action",
  "next_action_date",
  "industry",
  "is_vip",
]);

export type LeadUpdateFields = {
  name?: string;
  company?: string;
  status?: LeadStatus;
  value?: number;
  notes?: string | null;
  source?: LeadSource | null;
  tags?: string[];
  email?: string;
  phone?: string;
  address?: string;
  website?: string;
  next_action?: string | null;
  next_action_date?: string | null;
  industry?: string | null;
  is_vip?: boolean;
};

export type LeadUpdateParseResult =
  | { ok: true; id: string; entityType: "lead" | "customer"; updates: LeadUpdateFields }
  | { ok: false; error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isValidDate = (value: string) => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)) return false;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day && Number.isFinite(Date.parse(value));
};

export function parseLeadUpdatePayload(input: unknown): LeadUpdateParseResult {
  if (!isRecord(input)) return { ok: false, error: "A JSON object is required." };
  if (Object.keys(input).some((key) => !ALLOWED_KEYS.has(key))) {
    return { ok: false, error: "The request contains unsupported fields." };
  }

  const { id, entity_type: entityType = "lead", ...rawUpdates } = input;
  if (typeof id !== "string" || !isUuid(id)) return { ok: false, error: "A valid lead id is required." };
  if (entityType !== "lead" && entityType !== "customer") return { ok: false, error: "Invalid entity type." };

  const updates: LeadUpdateFields = {};
  for (const [key, value] of Object.entries(rawUpdates)) {
    switch (key) {
      case "name":
        if (typeof value !== "string" || !value.trim()) return { ok: false, error: "Contact name is required." };
        updates.name = value.trim();
        break;
      case "company":
      case "phone":
      case "address":
      case "website":
        if (typeof value !== "string") return { ok: false, error: `${key} must be a string.` };
        updates[key] = value.trim();
        break;
      case "status":
        if (typeof value !== "string" || !LEAD_STATUSES.has(value as LeadStatus)) return { ok: false, error: "Invalid lead status." };
        updates.status = value as LeadStatus;
        break;
      case "value":
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return { ok: false, error: "Value must be a non-negative number." };
        updates.value = value;
        break;
      case "notes":
      case "next_action":
      case "industry":
        if (value !== null && typeof value !== "string") return { ok: false, error: `${key} must be text or null.` };
        updates[key] = typeof value === "string" ? value.trim() : null;
        break;
      case "source":
        if (value !== null && (typeof value !== "string" || !LEAD_SOURCES.has(value as LeadSource))) return { ok: false, error: "Invalid lead source." };
        updates.source = value as LeadSource | null;
        break;
      case "tags":
        if (!Array.isArray(value) || value.some((tag) => typeof tag !== "string")) return { ok: false, error: "Tags must be an array of strings." };
        updates.tags = value.map((tag) => (tag as string).trim()).filter(Boolean);
        break;
      case "email":
        if (typeof value !== "string" || (value.trim() !== "" && !isEmail(value.trim()))) return { ok: false, error: "Invalid email address." };
        updates.email = value.trim();
        break;
      case "next_action_date":
        if (value !== null && (typeof value !== "string" || !isValidDate(value))) return { ok: false, error: "Invalid next action date." };
        updates.next_action_date = value as string | null;
        break;
      case "is_vip":
        if (typeof value !== "boolean") return { ok: false, error: "is_vip must be a boolean." };
        updates.is_vip = value;
        break;
    }
  }

  if (Object.keys(updates).length === 0) return { ok: false, error: "At least one update field is required." };
  return { ok: true, id, entityType, updates };
}
