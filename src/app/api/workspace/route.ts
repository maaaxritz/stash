import { assertMutationAllowed, json, ownerKey, requireViewer } from "../../../lib/auth";
import { countsFor, createArea, createProject, listAreas, listProjects, listTodos, seedIfEmpty } from "../../../lib/queries";
import { googleConfigured, googleConnected } from "../../../lib/google";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const ownerId = ownerKey(viewer);
  await seedIfEmpty(ownerId);
  const [areas, projects, todos, connected] = await Promise.all([
    listAreas(ownerId),
    listProjects(ownerId),
    listTodos(ownerId),
    googleConnected(ownerId),
  ]);
  return json({
    me: {
      name: viewer.kind === "person" ? viewer.name : viewer.name || "API key",
      email: viewer.kind === "person" ? viewer.email : "",
      simulated: viewer.simulated,
    },
    areas,
    projects,
    todos,
    counts: countsFor(todos),
    google: { configured: googleConfigured(), connected },
  });
}

export async function POST(request: Request) {
  const blocked = assertMutationAllowed(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const ownerId = ownerKey(viewer);
  const body = (await request.json().catch(() => ({}))) as {
    kind?: string;
    title?: string;
    areaId?: string | null;
  };
  if (body.kind === "area") {
    return json(await createArea(ownerId, body.title ?? "New Area"));
  }
  if (body.kind === "project") {
    return json(await createProject(ownerId, body.title ?? "New Project", body.areaId ?? null));
  }
  return json({ error: "unknown kind" }, 400);
}
