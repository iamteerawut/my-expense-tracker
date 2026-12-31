import { getIdentity } from "../../cursor/identity";

function grokHosted(): boolean {
  return Boolean(process.env.CURSOR_APP_ID?.trim());
}

export async function requirePerson(request: Request): Promise<true | Response> {
  if (!grokHosted()) return true;

  const identity = await getIdentity(request);
  if (!identity.verified) {
    return Response.json(
      { error: "ต้องเข้าสู่ระบบก่อน" },
      { status: 401, headers: { "cache-control": "private, no-store" } },
    );
  }
  if (identity.kind !== "person") {
    return Response.json(
      { error: "ใช้ได้เฉพาะเจ้าของบัญชี" },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  }
  return true;
}

export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}
