import { configuredLedgers, type Ledger } from "./ledgers";
import { normalizeSheetId } from "./sheet-id";
import {
  appendStoredLedger,
  invalidateStoredLedgers,
  prepareExternalSheet,
  readStoredLedgers,
  renameStoredLedger,
  unlinkStoredLedger,
  updateStoredLedgerTab,
} from "./sheets";

const KEY_RE = /^[a-z0-9-]{1,32}$/;
const SHEET_ID_RE = /^[a-zA-Z0-9-_]{20,}$/;

let cache: { at: number; ledgers: Ledger[] } | null = null;

export function clearLedgerCache() {
  cache = null;
  invalidateStoredLedgers();
}

export async function catalogLedgers(): Promise<Ledger[]> {
  const base = configuredLedgers();
  if (cache && Date.now() - cache.at < 60_000) return cache.ledgers;

  const stored = await readStoredLedgers();
  const ledgers = [...base];
  const ids = new Set(base.map((ledger) => ledger.sheetId));
  const keys = new Set(base.map((ledger) => ledger.key));
  for (const item of stored) {
    if (!SHEET_ID_RE.test(item.sheetId) || ids.has(item.sheetId) || keys.has(item.key)) continue;
    if (!KEY_RE.test(item.key)) continue;
    ledgers.push({
      key: item.key,
      label: item.label,
      sheetId: item.sheetId,
      tab: item.tab ?? "",
    });
    ids.add(item.sheetId);
    keys.add(item.key);
  }
  cache = { at: Date.now(), ledgers };
  return ledgers;
}

export async function resolveCatalogLedger(
  requested: string | null | undefined,
): Promise<Ledger | null> {
  const key = requested?.trim().toLowerCase() ?? "";
  if (!key) return null;
  const ledgers = await catalogLedgers();
  return ledgers.find((ledger) => ledger.key === key) ?? null;
}

function nextKey(ledgers: Ledger[]): string {
  let index = ledgers.length + 1;
  let key = `sheet-${index}`;
  const used = new Set(ledgers.map((ledger) => ledger.key));
  while (used.has(key)) {
    index += 1;
    key = `sheet-${index}`;
  }
  return key;
}

export async function addCatalogLedger(
  label: string,
  sheetInput: string,
  tab = "",
): Promise<Ledger> {
  const name = label.trim();
  const sheetId = normalizeSheetId(sheetInput);
  if (!name || name.length > 40) {
    throw new Error("กรุณาใส่ชื่อชีต");
  }
  if (!SHEET_ID_RE.test(sheetId)) {
    throw new Error("ลิงก์ Google Sheet ไม่ถูกต้อง");
  }

  const ledgers = await catalogLedgers();
  if (ledgers.some((ledger) => ledger.sheetId === sheetId)) {
    throw new Error("ชีตนี้ถูกเพิ่มไว้แล้ว");
  }

  const selectedTab = await prepareExternalSheet(sheetId, tab.trim());
  const ledger = { key: nextKey(ledgers), label: name, sheetId, tab: selectedTab };
  await appendStoredLedger(ledger);
  clearLedgerCache();
  return ledger;
}

export async function renameCatalogLedger(key: string, label: string): Promise<Ledger> {
  const name = label.trim();
  if (!name || name.length > 40) {
    throw new Error("กรุณาใส่ชื่อชีต");
  }
  const ledger = await renameStoredLedger(key.trim().toLowerCase(), name);
  clearLedgerCache();
  return ledger;
}

export async function setCatalogLedgerTab(key: string, tab: string): Promise<Ledger> {
  const selected = tab.trim();
  if (!selected) {
    throw new Error("เลือกแผ่นงานที่จะใช้บันทึก");
  }
  const ledger = await updateStoredLedgerTab(key.trim().toLowerCase(), selected);
  clearLedgerCache();
  return ledger;
}

export async function unlinkCatalogLedger(key: string): Promise<void> {
  await unlinkStoredLedger(key.trim().toLowerCase());
  clearLedgerCache();
}
