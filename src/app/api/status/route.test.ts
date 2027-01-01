import { expect, it, vi } from "vitest";
import { GET } from "./route";
import { catalogLedgers } from "@/lib/ledger-catalog";
import { probeSheet } from "@/lib/sheets";

vi.mock("@/lib/auth", () => ({ requirePerson: () => ({}), json: Response.json }));
vi.mock("@/lib/ledger-catalog", () => ({ catalogLedgers: vi.fn() }));
vi.mock("@/lib/sheets", () => ({
  isSheetConfigured: () => true,
  missingSheetSecrets: () => [],
  serviceAccountEmail: () => null,
  probeSheet: vi.fn(async () => null),
}));

it.each([
  ["removed", "first"],
  ["second", "second"],
  ["", "first"],
])("selects and checks the correct sheet for '%s'", async (requested, expected) => {
  vi.mocked(catalogLedgers).mockResolvedValueOnce(
    ["first", "second"].map((key) => ({ key, label: key, sheetId: key, tab: "" })),
  );
  const response = await GET(new Request(`http://localhost/api/status?ledger=${requested}`));
  expect(await response.json()).toMatchObject({ ledger: expected, sheetError: null });
  expect(probeSheet).toHaveBeenLastCalledWith(expected);
});

it("leaves the selection empty when the last sheet was removed", async () => {
  vi.mocked(catalogLedgers).mockResolvedValueOnce([]);
  const response = await GET(new Request("http://localhost/api/status?ledger=removed"));
  expect(await response.json()).toMatchObject({ ledger: "", sheetError: null });
});
