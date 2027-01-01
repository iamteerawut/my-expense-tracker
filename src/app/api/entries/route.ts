import { json, requirePerson } from "@/lib/auth";
import { requireLedgerKey } from "@/lib/require-ledger";
import { createSheetEntry, listSheetEntries, sheetErrorResponse } from "@/lib/sheets";
import { parseEntryInput } from "@/lib/validate";

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledger = await requireLedgerKey(request);
  if (ledger instanceof Response) return ledger;

  try {
    const result = await listSheetEntries(ledger.key);
    return json(result);
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}

export async function POST(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledger = await requireLedgerKey(request);
  if (ledger instanceof Response) return ledger;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  }

  const parsed = parseEntryInput(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  try {
    const entry = await createSheetEntry(parsed.value, ledger.key);
    return json({ entry }, 201);
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
