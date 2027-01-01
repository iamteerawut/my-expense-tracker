import { json, requirePerson } from "@/lib/auth";
import {
  addCatalogLedger,
  renameCatalogLedger,
  setCatalogLedgerTab,
  unlinkCatalogLedger,
} from "@/lib/ledger-catalog";
import { ledgerKeyFromRequest } from "@/lib/ledgers";
import { normalizeSheetId } from "@/lib/sheet-id";
import { listDataTabs, serviceAccountEmail, sheetErrorResponse, SheetError } from "@/lib/sheets";

const CLIENT_ERRORS = new Set([
  "กรุณาใส่ชื่อชีต",
  "ลิงก์ Google Sheet ไม่ถูกต้อง",
  "ชีตนี้ถูกเพิ่มไว้แล้ว",
  "เลือกแผ่นงานที่จะใช้บันทึก",
  "ไม่พบแผ่นงานที่เลือกในชีตนี้",
]);

function catalogFailure(error: unknown) {
  if (error instanceof SheetError) {
    return json({ error: error.message }, error.status);
  }
  if (error instanceof Error && CLIENT_ERRORS.has(error.message)) {
    return json({ error: error.message }, 400);
  }
  const mapped = sheetErrorResponse(error);
  return json({ error: mapped.message }, mapped.status);
}

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  if (!serviceAccountEmail()) {
    return json({ error: "ใส่ GOOGLE_SERVICE_ACCOUNT_JSON ก่อน แล้วค่อยเพิ่มชีต" }, 409);
  }

  const sheet = new URL(request.url).searchParams.get("sheet") ?? "";
  const sheetId = normalizeSheetId(sheet);
  if (!/^[a-zA-Z0-9-_]{20,}$/.test(sheetId)) {
    return json({ error: "ลิงก์ Google Sheet ไม่ถูกต้อง" }, 400);
  }

  try {
    const tabs = await listDataTabs(sheetId);
    return json({ tabs });
  } catch (error) {
    return catalogFailure(error);
  }
}

export async function POST(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  if (!serviceAccountEmail()) {
    return json({ error: "ใส่ GOOGLE_SERVICE_ACCOUNT_JSON ก่อน แล้วค่อยเพิ่มชีต" }, 409);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  }

  const payload = body as { label?: unknown; sheet?: unknown; tab?: unknown };
  const label = typeof payload.label === "string" ? payload.label : "";
  const sheet = typeof payload.sheet === "string" ? payload.sheet : "";
  const tab = typeof payload.tab === "string" ? payload.tab : "";

  try {
    const ledger = await addCatalogLedger(label, sheet, tab);
    return json({ ledger: { key: ledger.key, label: ledger.label, tab: ledger.tab } }, 201);
  } catch (error) {
    return catalogFailure(error);
  }
}

export async function PATCH(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  }

  const payload = body as { key?: unknown; label?: unknown; tab?: unknown };
  const key = typeof payload.key === "string" ? payload.key : "";
  if (!key) return json({ error: "กรุณาเลือกชีต" }, 400);

  try {
    if (typeof payload.tab === "string") {
      const ledger = await setCatalogLedgerTab(key, payload.tab);
      return json({ ledger: { key: ledger.key, label: ledger.label, tab: ledger.tab } });
    }
    const label = typeof payload.label === "string" ? payload.label : "";
    const ledger = await renameCatalogLedger(key, label);
    return json({ ledger: { key: ledger.key, label: ledger.label, tab: ledger.tab } });
  } catch (error) {
    return catalogFailure(error);
  }
}

export async function DELETE(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const key = ledgerKeyFromRequest(request)?.trim() ?? "";
  if (!key) return json({ error: "กรุณาเลือกชีต" }, 400);

  try {
    await unlinkCatalogLedger(key);
    return json({ ok: true });
  } catch (error) {
    return catalogFailure(error);
  }
}
