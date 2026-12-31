import { normalizeSheetId } from "./sheet-id";

export type Ledger = {
  key: string;
  label: string;
  sheetId: string;
};

export type PublicLedger = {
  key: string;
  label: string;
};

const KEY_RE = /^[a-z0-9-]{1,32}$/;
const SHEET_ID_RE = /^[a-zA-Z0-9-_]{20,}$/;

export const LOCAL_LEDGERS: PublicLedger[] = [
  { key: "me", label: "Teerawut" },
  { key: "mom", label: "คุณแม่" },
];

function cleanKey(value: string, fallback: string): string {
  const key = value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  return KEY_RE.test(key) ? key : fallback;
}

function parseSheetList(raw: string): Ledger[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const ledgers: Ledger[] = [];
  const used = new Set<string>();
  for (const [index, item] of parsed.entries()) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const label = typeof row.label === "string" ? row.label.trim() : "";
    const sheetId = normalizeSheetId(
      typeof row.sheetId === "string"
        ? row.sheetId
        : typeof row.id === "string"
          ? row.id
          : "",
    );
    if (!label || !SHEET_ID_RE.test(sheetId)) continue;
    const fallback = index === 0 ? "me" : `ledger-${index + 1}`;
    let key = cleanKey(typeof row.key === "string" ? row.key : label, fallback);
    if (used.has(key)) key = `${key}-${index + 1}`;
    used.add(key);
    ledgers.push({ key, label, sheetId });
  }
  return ledgers;
}

export function configuredLedgers(): Ledger[] {
  const listed = process.env.GOOGLE_SHEETS?.trim();
  if (listed) return parseSheetList(listed);

  const sheetId = normalizeSheetId(process.env.GOOGLE_SHEET_ID ?? "");
  if (SHEET_ID_RE.test(sheetId)) {
    return [{ key: "me", label: "Teerawut", sheetId }];
  }
  return [];
}

export function publicLedgers(): PublicLedger[] {
  const configured = configuredLedgers();
  if (configured.length > 0) {
    return configured.map(({ key, label }) => ({ key, label }));
  }
  return LOCAL_LEDGERS;
}

export function resolveLedger(requested: string | null | undefined): Ledger | null {
  const ledgers = configuredLedgers();
  if (ledgers.length === 0) return null;
  const key = requested?.trim().toLowerCase() ?? "";
  return ledgers.find((ledger) => ledger.key === key) ?? ledgers[0] ?? null;
}

export function ledgerKeyFromRequest(request: Request): string | null {
  return new URL(request.url).searchParams.get("ledger");
}
