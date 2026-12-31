import { requireIdentity } from "../../cursor/identity";

export async function requirePerson(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  if (identity.kind !== "person") {
    return Response.json(
      { error: "ใช้ได้เฉพาะเจ้าของบัญชี" },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  }
  return identity;
}

export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}
