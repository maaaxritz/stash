import { requireIdentity, type Identity } from "../../cursor/identity";

export type Viewer = Extract<Identity, { verified: true }>;

export function ownerKey(identity: Viewer): string {
  const stage = identity.stage === "preview" ? "preview" : "production";
  return `${stage}:${identity.sub}`;
}

export async function requireViewer(
  request: Request,
): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) {
    identity.headers.set("cache-control", "private, no-store");
    return identity;
  }
  return identity;
}

export function assertMutationAllowed(request: Request): Response | null {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (!site) {
    const origin = request.headers.get("origin");
    if (!origin || origin === "null") {
      return json({ error: "forbidden" }, 403);
    }
    return null;
  }
  return json({ error: "forbidden" }, 403);
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function noStore(response: Response): Response {
  response.headers.set("cache-control", "private, no-store");
  return response;
}
