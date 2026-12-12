import type { ChecklistItem, PageBlock, RepeatRule, Todo, WhenKind, Workspace } from "./types";

async function parse<T>(response: Response | Promise<Response>): Promise<T> {
  const resolved = await response;
  if (!resolved.ok) {
    const text = await resolved.text();
    throw new Error(text || resolved.statusText);
  }
  return resolved.json() as Promise<T>;
}

export function loadWorkspace(): Promise<Workspace> {
  return parse(fetch("/api/workspace", { cache: "no-store" }));
}

export function createTodo(body: {
  title?: string;
  projectId?: string | null;
  areaId?: string | null;
  whenKind?: WhenKind;
  whenDate?: string | null;
  evening?: boolean;
}): Promise<Todo> {
  return parse(fetch("/api/todos", { method: "POST", body: JSON.stringify(body) }));
}

export function patchTodo(
  id: string,
  body: Partial<{
    title: string;
    notes: string;
    projectId: string | null;
    areaId: string | null;
    whenKind: WhenKind;
    whenDate: string | null;
    evening: boolean;
    repeatRule: RepeatRule;
    repeatAfterCompletion: boolean;
    completed: boolean;
    checklist: ChecklistItem[];
  }>,
): Promise<Todo> {
  return parse(fetch(`/api/todos/${id}`, { method: "PATCH", body: JSON.stringify(body) }));
}

export function removeTodo(id: string): Promise<void> {
  return parse(fetch(`/api/todos/${id}`, { method: "DELETE" }));
}

export function loadPage(todoId: string): Promise<{ todoId: string; title: string; blocks: PageBlock[] }> {
  return parse(fetch(`/api/pages/${todoId}`, { cache: "no-store" }));
}

export function savePage(todoId: string, blocks: PageBlock[]): Promise<{ blocks: PageBlock[] }> {
  return parse(fetch(`/api/pages/${todoId}`, { method: "PUT", body: JSON.stringify({ blocks }) }));
}

export function createOrg(kind: "area" | "project", title: string, areaId?: string | null) {
  return parse(fetch("/api/workspace", { method: "POST", body: JSON.stringify({ kind, title, areaId }) }));
}

export function loadCalendar(from: string, to: string) {
  return parse<{ events: import("./types").CalendarEvent[] }>(
    fetch(`/api/calendar?from=${from}&to=${to}`, { cache: "no-store" }),
  );
}

export function googleConnect(origin: string) {
  return parse<{ url: string }>(
    fetch(`/api/google?connect=1&origin=${encodeURIComponent(origin)}`, { cache: "no-store" }),
  );
}

export function googleDisconnect() {
  return parse(fetch("/api/google", { method: "DELETE" }));
}
