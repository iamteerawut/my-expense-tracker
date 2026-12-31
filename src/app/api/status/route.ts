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
  const ledgers = configured
    ? (await catalogLedgers()).map(({ key, label }) => ({ key, label }))
    : publicLedgers();
  const requested = ledgerKeyFromRequest(request);
  const selected = configured
    ? ((await resolveCatalogLedger(requested))?.key ?? ledgers[0]?.key ?? "me")
    : (ledgers.find((ledger) => ledger.key === requested)?.key ?? ledgers[0]?.key ?? "me");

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
    serviceAccountEmail: serviceAccountEmail(),
  });
}
