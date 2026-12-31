import { json, requirePerson } from "@/lib/auth";
import {
  deleteSheetEntry,
  isSheetConfigured,
  probeSheet,
  sheetErrorResponse,
  updateSheetEntry,
} from "@/lib/sheets";
import { parseEntryId, parseEntryInput } from "@/lib/validate";

async function sheetReady() {
  if (!isSheetConfigured()) return false;
  const error = await probeSheet();
  return !error;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  if (!(await sheetReady())) {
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
    const entry = await updateSheetEntry(id, parsed.value);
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

  if (!(await sheetReady())) {
    return json({ error: "ยังไม่ได้เชื่อม Google Sheet", mode: "local" }, 409);
  }

  const { id: rawId } = await context.params;
  const id = parseEntryId(rawId);
  if (!id) return json({ error: "รหัสรายการไม่ถูกต้อง" }, 400);

  try {
    await deleteSheetEntry(id);
    return json({ ok: true });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
