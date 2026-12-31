export type EntryType = "income" | "expense";

export type Entry = {
  id: string;
  date: string;
  time: string;
  name: string;
  type: EntryType;
  amount: number;
  created_at: string;
};

export type EntryInput = {
  date: string;
  time: string;
  name: string;
  type: EntryType;
  amount: number;
};

export type StorageMode = "sheet" | "local";

export type StatusResponse = {
  mode: StorageMode;
  configured: boolean;
  missing: string[];
  sheetError: string | null;
  viewerName: string;
  preview: boolean;
};

export const SHEET_HEADERS = [
  "id",
  "date",
  "time",
  "name",
  "type",
  "amount",
  "created_at",
] as const;
