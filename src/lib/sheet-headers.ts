import { SHEET_HEADERS } from "./types";

export function matchSheetHeaders(
  headerRow: unknown[],
): Record<(typeof SHEET_HEADERS)[number], number> | null {
  const labels = headerRow.map((cell) => String(cell ?? "").trim().toLowerCase());
  const index = {} as Record<(typeof SHEET_HEADERS)[number], number>;
  for (const header of SHEET_HEADERS) {
    const found = labels.indexOf(header);
    if (found === -1) return null;
    index[header] = found;
  }
  return index;
}
