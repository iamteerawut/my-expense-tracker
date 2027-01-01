import { json, requirePerson } from "@/lib/auth";
import { catalogLedgers } from "@/lib/ledger-catalog";
import { ledgerKeyFromRequest } from "@/lib/ledgers";
import {
  isSheetConfigured,
  missingSheetSecrets,
  probeSheet,
  serviceAccountEmail,
} from "@/lib/sheets";

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const configured = isSheetConfigured();
  let ledgers: { key: string; label: string; tab: string }[] = [];
  let sheetError: string | null = null;
  if (configured) {
    try {
      ledgers = (await catalogLedgers()).map(({ key, label, tab }) => ({ key, label, tab }));
    } catch (error) {
      sheetError = error instanceof Error ? error.message : "เชื่อม Google Sheet ไม่สำเร็จ";
      ledgers = [];
    }
  }

  const requested = ledgerKeyFromRequest(request)?.trim().toLowerCase() ?? "";
  // The saved selection is a preference only. Writes still require an exact match.
  const selected = ledgers.find(({ key }) => key === requested)?.key ?? ledgers[0]?.key ?? "";

  if (configured && !sheetError && selected) {
    sheetError = await probeSheet(selected);
  }

  return json({
    configured,
    missing: missingSheetSecrets(),
    sheetError,
    ledgers,
    ledger: selected,
    serviceAccountEmail: serviceAccountEmail(),
  });
}
