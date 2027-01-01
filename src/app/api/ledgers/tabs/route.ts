import { json, requirePerson } from "@/lib/auth";
import { catalogLedgers } from "@/lib/ledger-catalog";
import { ledgerKeyFromRequest } from "@/lib/ledgers";
import { listDataTabs, serviceAccountEmail, sheetErrorResponse } from "@/lib/sheets";

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  if (!serviceAccountEmail()) {
    return json({ error: "ใส่ GOOGLE_SERVICE_ACCOUNT_JSON ก่อน แล้วค่อยเพิ่มชีต" }, 409);
  }

  const key = ledgerKeyFromRequest(request)?.trim().toLowerCase() ?? "";
  if (!key) return json({ error: "กรุณาเลือกชีต" }, 400);

  try {
    const ledger = (await catalogLedgers()).find((item) => item.key === key);
    if (!ledger) return json({ error: "ชีตนี้ใช้ไม่ได้แล้ว" }, 404);
    const tabs = await listDataTabs(ledger.sheetId);
    return json({ tabs, tab: ledger.tab });
  } catch (error) {
    const mapped = sheetErrorResponse(error);
    return json({ error: mapped.message }, mapped.status);
  }
}
