import { assertMutationAllowed, json, ownerKey, requireViewer } from "../../../lib/auth";
import { createTodo } from "../../../lib/queries";
import type { WhenKind } from "../../../lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const blocked = assertMutationAllowed(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    notes?: string;
    projectId?: string | null;
    areaId?: string | null;
    whenKind?: WhenKind;
    whenDate?: string | null;
    evening?: boolean;
  };
  const todo = await createTodo(ownerKey(viewer), body);
  return json(todo);
}
