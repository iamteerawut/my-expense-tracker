import { json, requirePerson } from "@/lib/auth";
import { catalogLedgers, resolveCatalogLedger } from "@/lib/ledger-catalog";
import { ledgerKeyFromRequest, publicLedgers } from "@/lib/ledgers";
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
  let ledgers = publicLedgers();
  let sheetError: string | null = null;
  if (configured) {
    try {
      ledgers = (await catalogLedgers()).map(({ key, label }) => ({ key, label }));
    } catch (error) {
      sheetError = error instanceof Error ? error.message : "เชื่อม Google Sheet ไม่สำเร็จ";
      ledgers = [];
    }
  }
  const requested = ledgerKeyFromRequest(request);
  const selected = configured
    ? ((await resolveCatalogLedger(requested).catch(() => null))?.key ?? ledgers[0]?.key ?? "me")
    : (ledgers.find((ledger) => ledger.key === requested)?.key ?? ledgers[0]?.key ?? "me");

  if (configured && !sheetError && ledgers.length > 0) {
    sheetError = await probeSheet(selected);
  }

  return json({
    mode: configured && ledgers.length > 0 && !sheetError ? "sheet" : "local",
    configured,
    missing: missingSheetSecrets(),
    sheetError,
    viewerName: identity.name || "Teerawut",
    preview: identity.preview,
    ledgers,
    ledger: selected,
    serviceAccountEmail: serviceAccountEmail(),
  });
}
