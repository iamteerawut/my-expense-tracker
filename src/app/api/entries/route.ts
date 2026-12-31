import { json, requirePerson } from "@/lib/auth";
import { ledgerKeyFromRequest } from "@/lib/ledgers";
import {
  createSheetEntry,
  isSheetConfigured,
  listSheetEntries,
  probeSheet,
  sheetErrorResponse,
} from "@/lib/sheets";
import { parseEntryInput } from "@/lib/validate";

async function sheetReady(ledgerKey: string | null) {
  if (!isSheetConfigured()) return false;
  const error = await probeSheet(ledgerKey);
  return !error;
}

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledgerKey = ledgerKeyFromRequest(request);
  if (!(await sheetReady(ledgerKey))) {
    return json({ mode: "local", entries: [] });
  }

  try {
    const entries = await listSheetEntries(ledgerKey);
    return json({ mode: "sheet", entries });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}

export async function POST(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledgerKey = ledgerKeyFromRequest(request);
  if (!(await sheetReady(ledgerKey))) {
    return json({ error: "ยังไม่ได้เชื่อม Google Sheet", mode: "local" }, 409);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  }

  const parsed = parseEntryInput(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  try {
    const entry = await createSheetEntry(parsed.value, ledgerKey);
    return json({ entry }, 201);
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
