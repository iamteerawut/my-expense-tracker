import { requirePerson } from "@/lib/auth";
import { ledgerKeyFromRequest } from "@/lib/ledgers";
import { buildWorkbook } from "@/lib/excel";
import { isSheetConfigured, listSheetEntries, probeSheet, sheetErrorResponse } from "@/lib/sheets";
import type { Entry } from "@/lib/types";
import { compareEntriesNewestFirst, parseEntryInput, parseEntryId } from "@/lib/validate";

function parseExportEntries(body: unknown): Entry[] | null {
  if (!body || typeof body !== "object") return null;
  const entries = (body as { entries?: unknown }).entries;
  if (!Array.isArray(entries) || entries.length > 10_000) return null;
  const parsed: Entry[] = [];
  for (const item of entries) {
    if (!item || typeof item !== "object") return null;
    const raw = item as Record<string, unknown>;
    const id = parseEntryId(raw.id);
    const input = parseEntryInput(raw);
    if (!id || !input.ok) return null;
    const created =
      typeof raw.created_at === "string" && raw.created_at.trim()
        ? raw.created_at.trim().slice(0, 40)
        : "";
    parsed.push({ id, ...input.value, created_at: created });
  }
  return parsed.sort(compareEntriesNewestFirst);
}

export async function POST(request: Request) {
  const identity = await requirePerson(request);
  if (identity instanceof Response) return identity;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const ledgerKey = ledgerKeyFromRequest(request);
  let entries: Entry[] = [];
  const sheetReady = isSheetConfigured() && !(await probeSheet(ledgerKey));

  if (sheetReady) {
    try {
      const all = await listSheetEntries(ledgerKey);
      const ids = Array.isArray((body as { ids?: unknown }).ids)
        ? ((body as { ids: unknown[] }).ids.filter((id) => typeof id === "string") as string[])
        : null;
      entries = ids ? all.filter((entry) => ids.includes(entry.id)) : all;
      entries.sort(compareEntriesNewestFirst);
    } catch (error) {
      const mapped = sheetErrorResponse(error);
      return Response.json(
        { error: mapped.message },
        { status: mapped.status, headers: { "cache-control": "private, no-store" } },
      );
    }
  } else {
    const local = parseExportEntries(body);
    if (!local) {
      return Response.json(
        { error: "ส่งออกรายการไม่สำเร็จ" },
        { status: 400, headers: { "cache-control": "private, no-store" } },
      );
    }
    entries = local;
  }

  const buffer = await buildWorkbook(entries);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="ledger-${stamp}.xlsx"`,
      "cache-control": "private, no-store",
    },
  });
}
