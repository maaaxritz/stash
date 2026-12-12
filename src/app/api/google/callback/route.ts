import { ownerKey, requireViewer } from "../../../../lib/auth";
import { exchangeCode, parseOAuthState } from "../../../../lib/google";

export const dynamic = "force-dynamic";

function redirectTo(path: string, origin?: string): Response {
  if (origin) return Response.redirect(new URL(path, origin), 302);
  return new Response(null, { status: 302, headers: { location: path } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const err = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const parsed = state ? parseOAuthState(state) : null;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (err || !code || !parsed || ownerKey(viewer) !== parsed.ownerId) {
    return redirectTo("/?gcal=error", parsed?.origin);
  }
  try {
    await exchangeCode(parsed.ownerId, parsed.origin, code);
    return redirectTo("/?gcal=connected", parsed.origin);
  } catch {
    return redirectTo("/?gcal=error", parsed.origin);
  }
}
