import { json, ownerKey, requireViewer } from "../../../lib/auth";
import { listGoogleEvents } from "../../../lib/google";
import { listTodos } from "../../../lib/queries";
import type { CalendarEvent } from "../../../lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const ownerId = ownerKey(viewer);
  const url = new URL(request.url);
  const from = url.searchParams.get("from") || new Date().toISOString().slice(0, 10);
  const to = url.searchParams.get("to") || from;
  const todos = await listTodos(ownerId);
  const stash: CalendarEvent[] = todos
    .filter((todo) => todo.whenDate && !todo.completedAt)
    .map((todo) => ({
      id: `stash:${todo.id}`,
      title: todo.title,
      date: todo.whenDate as string,
      allDay: true,
      source: "stash" as const,
      todoId: todo.id,
      completed: false,
      evening: todo.evening,
    }));
  const completed: CalendarEvent[] = todos
    .filter((todo) => todo.whenDate && todo.completedAt)
    .map((todo) => ({
      id: `stash:${todo.id}`,
      title: todo.title,
      date: todo.whenDate as string,
      allDay: true,
      source: "stash" as const,
      todoId: todo.id,
      completed: true,
      evening: todo.evening,
    }));
  const google = await listGoogleEvents(ownerId, from, to);
  const linked = new Set(todos.map((todo) => todo.googleEventId).filter(Boolean));
  const extraGoogle = google.filter((event) => !linked.has(event.id.replace(/^gcal:/, "")));
  return json({ events: [...stash, ...completed, ...extraGoogle] });
}
