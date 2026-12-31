import { json, requirePerson } from "@/lib/auth";
import { addCatalogLedger } from "@/lib/ledger-catalog";
import { serviceAccountEmail, sheetErrorResponse } from "@/lib/sheets";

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

  const label = typeof (body as { label?: unknown }).label === "string" ? (body as { label: string }).label : "";
  const sheet = typeof (body as { sheet?: unknown }).sheet === "string" ? (body as { sheet: string }).sheet : "";

  try {
    const ledger = await addCatalogLedger(label, sheet);
    return json({ ledger: { key: ledger.key, label: ledger.label } }, 201);
  } catch (error) {
    if (error instanceof Error && !(error instanceof Error && "status" in error)) {
      const message = error.message;
      if (
        message === "กรุณาใส่ชื่อชีต" ||
        message === "ลิงก์ Google Sheet ไม่ถูกต้อง" ||
        message === "ชีตนี้ถูกเพิ่มไว้แล้ว"
      ) {
        return json({ error: message }, 400);
      }
    }
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
