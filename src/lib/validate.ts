import type { Entry, EntryInput, EntryType } from "./types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID_RE = /^[A-Za-z0-9._:-]{8,80}$/;

export function isEntryType(value: unknown): value is EntryType {
  return value === "income" || value === "expense";
}

export function normalizeType(value: unknown): EntryType | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "income" || trimmed === "รายรับ") return "income";
  if (trimmed === "expense" || trimmed === "รายจ่าย") return "expense";
  return null;
}

export function isValidDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function parseEntryInput(body: unknown): { ok: true; value: EntryInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "ข้อมูลไม่ครบ" };
  }
  const raw = body as Record<string, unknown>;
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!name) return { ok: false, error: "กรุณาใส่ชื่อรายการ" };
  if (name.length > 120) return { ok: false, error: "ชื่อรายการยาวเกินไป" };

  const type = normalizeType(raw.type);
  if (!type) return { ok: false, error: "กรุณาเลือกประเภทรายรับหรือรายจ่าย" };

  const amount =
    typeof raw.amount === "number"
      ? raw.amount
      : typeof raw.amount === "string"
        ? Number(raw.amount.replace(/,/g, "").trim())
        : NaN;
  if (!Number.isFinite(amount) || amount <= 0 || amount > 99_999_999.99) {
    return { ok: false, error: "จำนวนเงินต้องมากกว่า 0" };
  }
  const rounded = Math.round(amount * 100) / 100;

  const date = typeof raw.date === "string" ? raw.date.trim() : "";
  if (!isValidDate(date)) return { ok: false, error: "วันที่ไม่ถูกต้อง" };

  const timeRaw = typeof raw.time === "string" ? raw.time.trim() : "";
  const time = timeRaw === "" ? "" : timeRaw.slice(0, 5);
  if (time && !TIME_RE.test(time)) return { ok: false, error: "เวลาไม่ถูกต้อง" };

  return {
    ok: true,
    value: { name, type, amount: rounded, date, time },
  };
}

export function parseEntryId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const id = value.trim();
  return ID_RE.test(id) ? id : null;
}

export function parseAmountCell(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const rounded = Math.round(value * 100) / 100;
    return rounded > 0 ? rounded : null;
  }
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/,/g, "").replace(/[฿\s]/g, "").trim();
  if (!cleaned) return null;
  const amount = Number(cleaned);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100) / 100;
}

export function compareEntriesNewestFirst(a: Entry, b: Entry): number {
  const date = b.date.localeCompare(a.date);
  if (date !== 0) return date;
  const created = b.created_at.localeCompare(a.created_at);
  if (created !== 0) return created;
  return (b.time || "").localeCompare(a.time || "");
}

export function filterEntries(
  entries: Entry[],
  filters: { month: string; type: "all" | EntryType; query: string },
): Entry[] {
  const query = filters.query.trim().toLowerCase();
  return entries
    .filter((entry) => {
      if (filters.month !== "all" && !entry.date.startsWith(filters.month)) return false;
      if (filters.type !== "all" && entry.type !== filters.type) return false;
      if (query && !entry.name.toLowerCase().includes(query)) return false;
      return true;
    })
    .sort(compareEntriesNewestFirst);
}
