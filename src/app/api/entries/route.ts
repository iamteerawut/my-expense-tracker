import { json, requirePerson } from "@/lib/auth";
import {
  createSheetEntry,
  isSheetConfigured,
  listSheetEntries,
  probeSheet,
  sheetErrorResponse,
} from "@/lib/sheets";
import { parseEntryInput } from "@/lib/validate";

async function sheetReady() {
  if (!isSheetConfigured()) return false;
  const error = await probeSheet();
  return !error;
}

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  if (!(await sheetReady())) {
    return json({ mode: "local", entries: [] });
  }

  try {
    const entries = await listSheetEntries();
    return json({ mode: "sheet", entries });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}

export async function POST(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  if (!(await sheetReady())) {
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
    const entry = await createSheetEntry(parsed.value);
    return json({ entry }, 201);
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
