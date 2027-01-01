import { json } from "./auth";
import { catalogLedgers, resolveCatalogLedger } from "./ledger-catalog";
import { ledgerKeyFromRequest } from "./ledgers";
import { isSheetConfigured } from "./sheets";

export async function requireLedgerKey(
  request: Request,
): Promise<{ key: string } | Response> {
  if (!isSheetConfigured()) {
    return json({ error: "ยังไม่ได้เชื่อม Google Sheet" }, 409);
  }

  const ledgerKey = ledgerKeyFromRequest(request)?.trim() ?? "";
  if (!ledgerKey) {
    return json({ error: "กรุณาเลือกชีต" }, 400);
  }

  let ledgers;
  try {
    ledgers = await catalogLedgers();
  } catch (error) {
    const message = error instanceof Error ? error.message : "เชื่อม Google Sheet ไม่สำเร็จ";
    return json({ error: message }, 502);
  }

  if (ledgers.length === 0) {
    return json({ error: "เพิ่มชีตก่อนจึงจะบันทึกได้" }, 409);
  }

  const ledger = await resolveCatalogLedger(ledgerKey);
  if (!ledger) {
    return json({ error: "ชีตนี้ใช้ไม่ได้แล้ว" }, 404);
  }

  return { key: ledger.key };
}
