import { JWT } from "google-auth-library";
import { bangkokNowIso } from "./bangkok";
import { configuredLedgers, resolveLedger } from "./ledgers";
import type { Entry, EntryInput } from "./types";
import { SHEET_HEADERS } from "./types";
import {
  compareEntriesNewestFirst,
  normalizeType,
  parseAmountCell,
  parseEntryId,
} from "./validate";

const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

type SheetConfig = {
  sheetId: string;
  clientEmail: string;
  privateKey: string;
};

type SheetRow = {
  rowNumber: number;
  entry: Entry;
};

export class SheetError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

export function missingSheetSecrets(): string[] {
  const missing: string[] = [];
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) {
    missing.push("GOOGLE_SERVICE_ACCOUNT_JSON");
  }
  if (configuredLedgers().length === 0) {
    missing.push("GOOGLE_SHEETS หรือ GOOGLE_SHEET_ID");
  }
  return missing;
}

export function isSheetConfigured(): boolean {
  return missingSheetSecrets().length === 0;
}

function readConfig(ledgerKey?: string | null): SheetConfig {
  const missing = missingSheetSecrets();
  if (missing.length > 0) {
    throw new SheetError("ยังไม่ได้เชื่อม Google Sheet", 503);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON ?? "");
  } catch {
    throw new SheetError("คีย์บัญชีบริการไม่ใช่ JSON ที่ถูกต้อง", 500);
  }
  if (!parsed || typeof parsed !== "object") {
    throw new SheetError("คีย์บัญชีบริการไม่ครบ", 500);
  }
  const creds = parsed as Record<string, unknown>;
  const clientEmail = typeof creds.client_email === "string" ? creds.client_email.trim() : "";
  let privateKey = typeof creds.private_key === "string" ? creds.private_key : "";
  privateKey = privateKey.replace(/\\n/g, "\n");
  if (!clientEmail || !privateKey.includes("BEGIN PRIVATE KEY")) {
    throw new SheetError("คีย์บัญชีบริการไม่ครบ", 500);
  }

  const ledger = resolveLedger(ledgerKey);
  if (!ledger) {
    throw new SheetError("รหัส Google Sheet ไม่ถูกต้อง", 500);
  }

  return { sheetId: ledger.sheetId, clientEmail, privateKey };
}

async function accessToken(config: SheetConfig): Promise<string> {
  const client = new JWT({
    email: config.clientEmail,
    key: config.privateKey,
    scopes: [SHEETS_SCOPE],
  });
  const token = await client.getAccessToken();
  if (!token.token) {
    throw new SheetError("ยืนยันตัวตนกับ Google ไม่สำเร็จ", 502);
  }
  return token.token;
}

async function sheetsFetch(
  config: SheetConfig,
  path: string,
  init: RequestInit = {},
): Promise<unknown> {
  const token = await accessToken(config);
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${config.sheetId}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    if (response.status === 403 || response.status === 404) {
      throw new SheetError(
        "เปิดชีตไม่ได้ ตรวจว่ารหัสชีตถูกต้อง และแชร์ชีตให้บัญชีบริการเป็นผู้แก้ไขแล้ว",
        502,
      );
    }
    throw new SheetError("เชื่อม Google Sheet ไม่สำเร็จ ลองใหม่อีกครั้ง", 502);
  }

  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text) as unknown;
}

function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
}

async function firstSheetTitle(config: SheetConfig): Promise<{ title: string; sheetId: number }> {
  const data = (await sheetsFetch(
    config,
    "?fields=sheets.properties(sheetId,title,index)",
  )) as {
    sheets?: { properties?: { sheetId?: number; title?: string; index?: number } }[];
  };
  const sheets = [...(data.sheets ?? [])].sort(
    (a, b) => (a.properties?.index ?? 0) - (b.properties?.index ?? 0),
  );
  const first = sheets[0]?.properties;
  if (!first?.title || typeof first.sheetId !== "number") {
    throw new SheetError("ไม่พบแผ่นงานใน Google Sheet", 502);
  }
  return { title: first.title, sheetId: first.sheetId };
}

function headerIndex(headerRow: unknown[]): Record<(typeof SHEET_HEADERS)[number], number> | null {
  const labels = headerRow.map((cell) => String(cell ?? "").trim().toLowerCase());
  const index = {} as Record<(typeof SHEET_HEADERS)[number], number>;
  for (const header of SHEET_HEADERS) {
    const found = labels.indexOf(header);
    if (found === -1) return null;
    index[header] = found;
  }
  return index;
}

function cell(row: unknown[], index: number): string {
  const value = row[index];
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function parseRow(
  row: unknown[],
  index: Record<(typeof SHEET_HEADERS)[number], number>,
): Entry | null {
  const id = parseEntryId(cell(row, index.id));
  const date = cell(row, index.date);
  const timeRaw = cell(row, index.time);
  const name = cell(row, index.name);
  const type = normalizeType(cell(row, index.type));
  const amount = parseAmountCell(row[index.amount] ?? cell(row, index.amount));
  const created = cell(row, index.created_at);
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !name || !type || amount === null) {
    return null;
  }
  const time = timeRaw.length >= 5 ? timeRaw.slice(0, 5) : timeRaw;
  return {
    id,
    date,
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : "",
    name,
    type,
    amount,
    created_at: created || `${date}T00:00:00+07:00`,
  };
}

async function readTable(config: SheetConfig): Promise<{
  title: string;
  sheetNumericId: number;
  rows: SheetRow[];
}> {
  const sheet = await firstSheetTitle(config);
  const range = encodeURIComponent(`${quoteSheetTitle(sheet.title)}!A:G`);
  const data = (await sheetsFetch(config, `/values/${range}`)) as {
    values?: unknown[][];
  };
  const values = data.values ?? [];

  if (values.length === 0) {
    await writeHeaders(config, sheet.title);
    return { title: sheet.title, sheetNumericId: sheet.sheetId, rows: [] };
  }

  let index = headerIndex(values[0] ?? []);
  if (!index) {
    await sheetsFetch(config, ":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [
          {
            insertDimension: {
              range: {
                sheetId: sheet.sheetId,
                dimension: "ROWS",
                startIndex: 0,
                endIndex: 1,
              },
              inheritFromBefore: false,
            },
          },
        ],
      }),
    });
    await writeHeaders(config, sheet.title);
    const refreshed = (await sheetsFetch(config, `/values/${range}`)) as { values?: unknown[][] };
    const nextValues = refreshed.values ?? [];
    index = headerIndex(nextValues[0] ?? []);
    if (!index) {
      throw new SheetError("หัวตารางในชีตไม่ตรงกับที่แอปใช้", 502);
    }
    const repaired: SheetRow[] = [];
    for (let i = 1; i < nextValues.length; i += 1) {
      const entry = parseRow(nextValues[i] ?? [], index);
      if (entry) repaired.push({ rowNumber: i + 1, entry });
    }
    return { title: sheet.title, sheetNumericId: sheet.sheetId, rows: repaired };
  }

  const rows: SheetRow[] = [];
  for (let i = 1; i < values.length; i += 1) {
    const entry = parseRow(values[i] ?? [], index);
    if (entry) rows.push({ rowNumber: i + 1, entry });
  }
  return { title: sheet.title, sheetNumericId: sheet.sheetId, rows };
}

async function writeHeaders(config: SheetConfig, title: string) {
  const range = encodeURIComponent(`${quoteSheetTitle(title)}!A1:G1`);
  await sheetsFetch(config, `/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [SHEET_HEADERS] }),
  });
}

function entryValues(entry: Entry): (string | number)[] {
  return [
    entry.id,
    entry.date,
    entry.time,
    entry.name,
    entry.type,
    entry.amount,
    entry.created_at,
  ];
}

export async function listSheetEntries(ledgerKey?: string | null): Promise<Entry[]> {
  const config = readConfig(ledgerKey);
  const table = await readTable(config);
  return table.rows.map((row) => row.entry).sort(compareEntriesNewestFirst);
}

export async function createSheetEntry(
  input: EntryInput,
  ledgerKey?: string | null,
): Promise<Entry> {
  const config = readConfig(ledgerKey);
  const table = await readTable(config);
  const entry: Entry = {
    id: crypto.randomUUID(),
    ...input,
    created_at: bangkokNowIso(),
  };
  const range = encodeURIComponent(`${quoteSheetTitle(table.title)}!A:G`);
  await sheetsFetch(
    config,
    `/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      body: JSON.stringify({ values: [entryValues(entry)] }),
    },
  );
  return entry;
}

export async function updateSheetEntry(
  id: string,
  input: EntryInput,
  ledgerKey?: string | null,
): Promise<Entry> {
  const config = readConfig(ledgerKey);
  const table = await readTable(config);
  const found = table.rows.find((row) => row.entry.id === id);
  if (!found) throw new SheetError("ไม่พบรายการนี้", 404);
  const entry: Entry = {
    ...found.entry,
    ...input,
    id: found.entry.id,
    created_at: found.entry.created_at,
  };
  const range = encodeURIComponent(
    `${quoteSheetTitle(table.title)}!A${found.rowNumber}:G${found.rowNumber}`,
  );
  await sheetsFetch(config, `/values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [entryValues(entry)] }),
  });
  return entry;
}

export async function deleteSheetEntry(id: string, ledgerKey?: string | null): Promise<void> {
  const config = readConfig(ledgerKey);
  const table = await readTable(config);
  const found = table.rows.find((row) => row.entry.id === id);
  if (!found) throw new SheetError("ไม่พบรายการนี้", 404);
  await sheetsFetch(config, ":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: table.sheetNumericId,
              dimension: "ROWS",
              startIndex: found.rowNumber - 1,
              endIndex: found.rowNumber,
            },
          },
        },
      ],
    }),
  });
}

export async function probeSheet(ledgerKey?: string | null): Promise<string | null> {
  if (!isSheetConfigured()) return null;
  try {
    const config = readConfig(ledgerKey);
    await firstSheetTitle(config);
    return null;
  } catch (error) {
    if (error instanceof SheetError) return error.message;
    return "เชื่อม Google Sheet ไม่สำเร็จ";
  }
}

export function sheetErrorResponse(error: unknown) {
  if (error instanceof SheetError) {
    return { message: error.message, status: error.status };
  }
  return { message: "เชื่อม Google Sheet ไม่สำเร็จ", status: 502 };
}
