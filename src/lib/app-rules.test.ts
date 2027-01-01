import { findEntryRow } from "./sheet-locate";
import { describe, expect, it } from "vitest";
import { isValidDate, parseAmountCell, parseEntryInput } from "./validate";
import { parseAmount } from "./money";
import { normalizeSheetId } from "./sheet-id";
import { matchSheetHeaders } from "./sheet-headers";

describe("amount parsing", () => {
  it("accepts baht amounts with up to two decimals", () => {
    expect(parseAmount("45.50")).toBe(45.5);
    expect(parseAmount("1,200")).toBe(1200);
    expect(parseAmount("0")).toBeNull();
    expect(parseAmount("12.345")).toBeNull();
  });

  it("reads sheet amount cells", () => {
    expect(parseAmountCell(320)).toBe(320);
    expect(parseAmountCell("฿45.50")).toBe(45.5);
    expect(parseAmountCell("")).toBeNull();
  });
});

describe("dates", () => {
  it("accepts real calendar dates only", () => {
    expect(isValidDate("2027-01-01")).toBe(true);
    expect(isValidDate("2027-02-29")).toBe(false);
    expect(isValidDate("2027-13-01")).toBe(false);
    expect(isValidDate("01-01-2027")).toBe(false);
  });

  it("rejects invalid dates on entry input", () => {
    const result = parseEntryInput({
      name: "ข้าวกลางวัน",
      type: "expense",
      amount: 45.5,
      date: "2027-02-29",
      time: "",
    });
    expect(result.ok).toBe(false);
  });
});

describe("sheet URL", () => {
  it("extracts the spreadsheet id from a Google Sheets link", () => {
    expect(
      normalizeSheetId("https://docs.google.com/spreadsheets/d/1AbCDefGhIjkLmNopQRstuVwxyz012345/edit#gid=0"),
    ).toBe("1AbCDefGhIjkLmNopQRstuVwxyz012345");
    expect(normalizeSheetId("  1AbCDefGhIjkLmNopQRstuVwxyz012345  ")).toBe(
      "1AbCDefGhIjkLmNopQRstuVwxyz012345",
    );
  });
});

describe("header matching", () => {
  it("matches the app headers regardless of case and spacing", () => {
    expect(
      matchSheetHeaders([" ID ", "Date", "time", "name", "type", "amount", "created_at"]),
    ).toEqual({
      id: 0,
      date: 1,
      time: 2,
      name: 3,
      type: 4,
      amount: 5,
      created_at: 6,
    });
  });

  it("rejects a header row that is missing a required column", () => {
    expect(matchSheetHeaders(["id", "date", "name", "type", "amount"])).toBeNull();
  });
});

describe("entry ID column", () => {
  it("counts the header and blank rows and trims IDs", () => {
    expect(findEntryRow([["entry001"], [], [" entry002 "]], "entry002")).toBe(4);
    expect(findEntryRow([[12345678]], "12345678")).toBe(2);
  });

  it("returns null for missing entries", () => {
    expect(findEntryRow([], "entry001")).toBeNull();
    expect(findEntryRow([["entry002"]], "entry001")).toBeNull();
  });
});
