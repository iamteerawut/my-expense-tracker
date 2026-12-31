import { json, requirePerson } from "@/lib/auth";
import { ledgerKeyFromRequest } from "@/lib/ledgers";
import {
  deleteSheetEntry,
  isSheetConfigured,
  probeSheet,
  sheetErrorResponse,
  updateSheetEntry,
} from "@/lib/sheets";
import { parseEntryId, parseEntryInput } from "@/lib/validate";

async function sheetReady(ledgerKey: string | null) {
  if (!isSheetConfigured()) return false;
  const error = await probeSheet(ledgerKey);
  return !error;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledgerKey = ledgerKeyFromRequest(request);
  if (!(await sheetReady(ledgerKey))) {
    return json({ error: "ยังไม่ได้เชื่อม Google Sheet", mode: "local" }, 409);
  }

  const { id: rawId } = await context.params;
  const id = parseEntryId(rawId);
  if (!id) return json({ error: "รหัสรายการไม่ถูกต้อง" }, 400);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  }
  const parsed = parseEntryInput(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  try {
    const entry = await updateSheetEntry(id, parsed.value, ledgerKey);
    return json({ entry });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledgerKey = ledgerKeyFromRequest(request);
  if (!(await sheetReady(ledgerKey))) {
    return json({ error: "ยังไม่ได้เชื่อม Google Sheet", mode: "local" }, 409);
  }

  const { id: rawId } = await context.params;
  const id = parseEntryId(rawId);
  if (!id) return json({ error: "รหัสรายการไม่ถูกต้อง" }, 400);

  try {
    await deleteSheetEntry(id, ledgerKey);
    return json({ ok: true });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
