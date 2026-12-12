import { assertMutationAllowed, json, ownerKey, requireViewer } from "../../../../lib/auth";
import { getPage, getTodo, upsertPage } from "../../../../lib/queries";
import type { PageBlock } from "../../../../lib/types";

export const dynamic = "force-dynamic";

function starterBlocks(): PageBlock[] {
  return [{ id: crypto.randomUUID(), type: "text", text: "" }];
}

export async function GET(request: Request, context: { params: Promise<{ todoId: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { todoId } = await context.params;
  const ownerId = ownerKey(viewer);
  const todo = await getTodo(ownerId, todoId);
  if (!todo) return json({ error: "not found" }, 404);
  const existing = await getPage(ownerId, todoId);
  if (existing) return json({ todoId, title: todo.title, blocks: existing });
  const blocks = starterBlocks();
  await upsertPage(ownerId, todoId, blocks);
  return json({ todoId, title: todo.title, blocks });
}

export async function PUT(request: Request, context: { params: Promise<{ todoId: string }> }) {
  const blocked = assertMutationAllowed(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { todoId } = await context.params;
  const ownerId = ownerKey(viewer);
  const todo = await getTodo(ownerId, todoId);
  if (!todo) return json({ error: "not found" }, 404);
  const body = (await request.json().catch(() => ({}))) as { blocks?: PageBlock[] };
  const blocks = Array.isArray(body.blocks) ? body.blocks.slice(0, 200) : starterBlocks();
  const saved = await upsertPage(ownerId, todoId, blocks);
  return json({ todoId, title: todo.title, blocks: saved });
}
