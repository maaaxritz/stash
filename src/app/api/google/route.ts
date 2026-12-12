import { assertMutationAllowed, json, ownerKey, requireViewer } from "../../../lib/auth";
import {
  authUrl,
  disconnectGoogle,
  googleConfigured,
  googleConnected,
  publicOriginFromRequest,
} from "../../../lib/google";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const ownerId = ownerKey(viewer);
  const configured = googleConfigured();
  const connected = configured ? await googleConnected(ownerId) : false;
  const url = new URL(request.url);
  if (url.searchParams.get("connect") === "1") {
    if (!configured) return json({ error: "Google Calendar is not configured" }, 400);
    const origin = publicOriginFromRequest(request, url.searchParams.get("origin") ?? undefined);
    if (!origin) return json({ error: "missing origin" }, 400);
    return json({ url: authUrl(ownerId, origin) });
  }
  return json({ configured, connected });
}

export async function DELETE(request: Request) {
  const blocked = assertMutationAllowed(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  await disconnectGoogle(ownerKey(viewer));
  return json({ connected: false, configured: googleConfigured() });
}
