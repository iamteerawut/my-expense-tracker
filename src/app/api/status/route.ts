import { json, requirePerson } from "@/lib/auth";
import { ledgerKeyFromRequest, publicLedgers, resolveLedger } from "@/lib/ledgers";
import { isSheetConfigured, missingSheetSecrets, probeSheet } from "@/lib/sheets";

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const ledgers = publicLedgers();
  const requested = ledgerKeyFromRequest(request);
  const selected =
    resolveLedger(requested)?.key ??
    ledgers.find((ledger) => ledger.key === requested)?.key ??
    ledgers[0]?.key ??
    "me";

  const configured = isSheetConfigured();
  const sheetError = configured ? await probeSheet(selected) : null;

  return json({
    mode: configured && !sheetError ? "sheet" : "local",
    configured,
    missing: missingSheetSecrets(),
    sheetError,
    viewerName: identity.name || "Teerawut",
    preview: identity.preview,
    ledgers,
    ledger: selected,
  });
}
