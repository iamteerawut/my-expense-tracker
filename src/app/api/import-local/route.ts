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

export async function POST(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledgerKey = ledgerKeyFromRequest(request);
  if (!isSheetConfigured() || (await probeSheet(ledgerKey))) {
    return json({ error: "ยังไม่ได้เชื่อม Google Sheet" }, 409);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
  }

  const entries = (body as { entries?: unknown }).entries;
  if (!Array.isArray(entries) || entries.length > 500) {
    return json({ error: "รายการนำเข้าไม่ถูกต้อง" }, 400);
  }

  try {
    const existing = await listSheetEntries(ledgerKey);
    const fingerprints = new Set(
      existing.map((entry) => `${entry.date}|${entry.time}|${entry.name}|${entry.type}|${entry.amount}`),
    );
    let imported = 0;
    for (const item of entries) {
      const parsed = parseEntryInput(item);
      if (!parsed.ok) continue;
      const key = `${parsed.value.date}|${parsed.value.time}|${parsed.value.name}|${parsed.value.type}|${parsed.value.amount}`;
      if (fingerprints.has(key)) continue;
      await createSheetEntry(parsed.value, ledgerKey);
      fingerprints.add(key);
      imported += 1;
    }
    return json({ imported });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
