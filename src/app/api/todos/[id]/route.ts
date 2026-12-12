import { assertMutationAllowed, json, ownerKey, requireViewer } from "../../../../lib/auth";
import { googleConfigured, syncTodoWhenToGoogle } from "../../../../lib/google";
import {
  completeTodo,
  deleteTodo,
  getTodo,
  replaceChecklist,
  updateTodo,
} from "../../../../lib/queries";
import type { ChecklistItem, RepeatRule, WhenKind } from "../../../../lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const todo = await getTodo(ownerKey(viewer), id);
  if (!todo) return json({ error: "not found" }, 404);
  return json(todo);
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertMutationAllowed(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const ownerId = ownerKey(viewer);
  const body = (await request.json().catch(() => ({}))) as {
    title?: string;
    notes?: string;
    projectId?: string | null;
    areaId?: string | null;
    whenKind?: WhenKind;
    whenDate?: string | null;
    evening?: boolean;
    repeatRule?: RepeatRule;
    repeatAfterCompletion?: boolean;
    completed?: boolean;
    checklist?: ChecklistItem[];
  };
  if (typeof body.completed === "boolean") {
    const todo = await completeTodo(ownerId, id, body.completed);
    if (!todo) return json({ error: "not found" }, 404);
    if (googleConfigured()) {
      const eventId = await syncTodoWhenToGoogle(ownerId, todo);
      if (eventId !== todo.googleEventId) {
        return json((await updateTodo(ownerId, id, { googleEventId: eventId })) ?? todo);
      }
    }
    return json(todo);
  }
  if (body.checklist) {
    const current = await getTodo(ownerId, id);
    if (!current) return json({ error: "not found" }, 404);
    await replaceChecklist(ownerId, id, body.checklist);
    return json(await getTodo(ownerId, id));
  }
  let todo = await updateTodo(ownerId, id, body);
  if (!todo) return json({ error: "not found" }, 404);
  if (
    googleConfigured() &&
    (body.whenKind !== undefined || body.whenDate !== undefined || body.title !== undefined)
  ) {
    const eventId = await syncTodoWhenToGoogle(ownerId, todo);
    if (eventId !== todo.googleEventId) {
      todo = (await updateTodo(ownerId, id, { googleEventId: eventId })) ?? todo;
    }
  }
  return json(todo);
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const blocked = assertMutationAllowed(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  const ok = await deleteTodo(ownerKey(viewer), id);
  if (!ok) return json({ error: "not found" }, 404);
  return json({ ok: true });
}
