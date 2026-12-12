import { todayIso } from "./dates";
import type { ListId, Todo } from "./types";

export function inList(todo: Todo, list: ListId, today = todayIso()): boolean {
  if (list === "logbook") return Boolean(todo.completedAt);
  if (todo.completedAt) return false;
  if (list === "inbox") return todo.whenKind === "inbox";
  if (list === "someday") return todo.whenKind === "someday";
  if (list === "anytime") return todo.whenKind === "anytime";
  if (list === "today") {
    if (todo.whenKind === "today" || todo.whenKind === "evening") return true;
    if (todo.whenKind === "date" && todo.whenDate && todo.whenDate <= today) return true;
    return false;
  }
  if (list === "upcoming") {
    return todo.whenKind === "date" && Boolean(todo.whenDate);
  }
  return false;
}

export function countsFor(todos: Todo[], today = todayIso()): Record<ListId, number> {
  const lists: ListId[] = ["inbox", "today", "upcoming", "anytime", "someday", "logbook"];
  const counts = {} as Record<ListId, number>;
  for (const list of lists) counts[list] = todos.filter((todo) => inList(todo, list, today)).length;
  return counts;
}
