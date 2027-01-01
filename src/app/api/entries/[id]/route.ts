import { json, requirePerson } from "@/lib/auth";
import { requireLedgerKey } from "@/lib/require-ledger";
import { deleteSheetEntry, sheetErrorResponse, updateSheetEntry } from "@/lib/sheets";
import { parseEntryId, parseEntryInput } from "@/lib/validate";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledger = await requireLedgerKey(request);
  if (ledger instanceof Response) return ledger;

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
    const entry = await updateSheetEntry(id, parsed.value, ledger.key);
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

  const ledger = await requireLedgerKey(request);
  if (ledger instanceof Response) return ledger;

  const { id: rawId } = await context.params;
  const id = parseEntryId(rawId);
  if (!id) return json({ error: "รหัสรายการไม่ถูกต้อง" }, 400);

  try {
    await deleteSheetEntry(id, ledger.key);
    return json({ ok: true });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
