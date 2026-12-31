import { json, requirePerson } from "@/lib/auth";
import { isSheetConfigured, missingSheetSecrets, probeSheet } from "@/lib/sheets";

export async function GET(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  const configured = isSheetConfigured();
  const sheetError = configured ? await probeSheet() : null;

  return json({
    mode: configured && !sheetError ? "sheet" : "local",
    configured,
    missing: missingSheetSecrets(),
    sheetError,
    viewerName: identity.name || "Teerawut",
    preview: identity.stage === "preview",
  });
}
