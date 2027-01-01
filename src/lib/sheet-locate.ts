import { parseEntryId } from "./validate";

// The column range starts at row 2. Blank cells still count toward the row number.
export function findEntryRow(column: unknown[][], id: string): number | null {
  const index = column.findIndex(([value]) => parseEntryId(String(value ?? "")) === id);
  return index < 0 ? null : index + 2;
}
