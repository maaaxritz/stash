"use client";

import { useMemo } from "react";
import type { CalMode } from "../lib/settings";
import type { CalendarEvent, Todo } from "../lib/types";

function iso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, n: number) {
  const next = new Date(date);
  next.setDate(date.getDate() + n);
  return next;
}

const MODES: { id: CalMode; label: string }[] = [
  { id: "day", label: "1 day" },
  { id: "three", label: "3 days" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
];

export function CalendarView({
  mode,
  cursor,
  events,
  todos,
  onCursor,
  onMode,
  onDrop,
  onComplete,
  onSelect,
}: {
  mode: CalMode;
  cursor: Date;
  events: CalendarEvent[];
  todos: Todo[];
  onCursor: (date: Date) => void;
  onMode: (mode: CalMode) => void;
  onDrop: (todoId: string, date: string) => void;
  onComplete: (todoId: string, completed: boolean) => void;
  onSelect: (todoId: string) => void;
}) {
  const days = useMemo(() => {
    if (mode === "day") return [new Date(cursor)];
    if (mode === "three") return [0, 1, 2].map((n) => addDays(cursor, n));
    if (mode === "week") {
      const start = new Date(cursor);
      start.setDate(cursor.getDate() - cursor.getDay());
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const start = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const begin = addDays(start, -start.getDay());
    return Array.from({ length: 42 }, (_, i) => addDays(begin, i));
  }, [cursor, mode]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of events) {
      const list = map.get(event.date) ?? [];
      list.push(event);
      map.set(event.date, list);
    }
    return map;
  }, [events]);

  const today = iso(new Date());
  const heading =
    mode === "month"
      ? cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })
      : mode === "day"
        ? cursor.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
        : `${days[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${days[days.length - 1].toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;

  const undated = todos.filter(
    (todo) =>
      !todo.completedAt &&
      (todo.whenKind === "inbox" || todo.whenKind === "anytime" || todo.whenKind === "someday"),
  );

  function shift(dir: number) {
    if (mode === "month") {
      const next = new Date(cursor);
      next.setMonth(next.getMonth() + dir);
      onCursor(next);
      return;
    }
    const step = mode === "week" ? 7 : mode === "three" ? 3 : 1;
    onCursor(addDays(cursor, dir * step));
  }

  const cols = mode === "month" || mode === "week" ? 7 : days.length;
  const compact = mode === "month" || mode === "week";

  return (
    <div className="flex h-full min-h-0 gap-3">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button type="button" className="rounded-md px-1.5 py-0.5 text-[var(--muted)] hover:bg-white/5" onClick={() => shift(-1)}>
              ‹
            </button>
            <h1 className="text-[18px] font-medium tracking-tight">{heading}</h1>
            <button type="button" className="rounded-md px-1.5 py-0.5 text-[var(--muted)] hover:bg-white/5" onClick={() => shift(1)}>
              ›
            </button>
            <button type="button" className="ml-1 text-[12px] text-[var(--muted)]" onClick={() => onCursor(new Date())}>
              Today
            </button>
          </div>
          <div className="seg">
            {MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                data-on={mode === item.id ? "true" : "false"}
                onClick={() => onMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        {(mode === "month" || mode === "week") && (
          <div className="mb-1 grid grid-cols-7 gap-1 text-[11px] text-[var(--muted)]">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="px-1.5 py-0.5">
                {d}
              </div>
            ))}
          </div>
        )}
        <div
          className={`grid min-h-0 flex-1 gap-1 ${mode === "month" ? "grid-rows-6" : "grid-rows-1"}`}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {days.map((day) => {
            const key = iso(day);
            const inMonth = day.getMonth() === cursor.getMonth();
            const list = byDate.get(key) ?? [];
            const faded = mode === "month" && !inMonth;
            return (
              <div
                key={key}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const todoId = event.dataTransfer.getData("text/stash-todo");
                  if (todoId) onDrop(todoId, key);
                }}
                className={`scroll-thin min-h-0 overflow-auto rounded-[10px] border p-1.5 ${
                  key === today ? "border-[var(--accent)]/35 bg-[var(--accent-soft)]" : "border-[var(--hairline)] bg-white/[0.02]"
                } ${faded ? "opacity-40" : ""}`}
              >
                <div className="mb-1 flex items-baseline justify-between px-1">
                  <span className="text-[11px] text-[var(--muted)]">
                    {compact
                      ? day.getDate()
                      : day.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
                  </span>
                  {key === today && <span className="text-[10px] text-[var(--accent)]">Today</span>}
                </div>
                {list.map((event) => (
                  <div
                    key={event.id}
                    draggable={Boolean(event.todoId)}
                    onDragStart={(ev) => {
                      if (event.todoId) ev.dataTransfer.setData("text/stash-todo", event.todoId);
                    }}
                    className="mb-1 flex items-start gap-1.5 rounded-md bg-black/25 px-1.5 py-1"
                  >
                    {event.todoId ? (
                      <button
                        type="button"
                        className="checkbox mt-0.5"
                        data-on={event.completed ? "true" : "false"}
                        onClick={() => onComplete(event.todoId!, !event.completed)}
                      />
                    ) : (
                      <span className="mt-1.5 h-1.5 w-1.5 flex-none rounded-full bg-sky-400/80" />
                    )}
                    <button
                      type="button"
                      className={`min-w-0 flex-1 text-left ${compact ? "truncate text-[11px]" : "text-[13px]"} ${
                        event.completed ? "text-[var(--muted)] line-through" : ""
                      }`}
                      onClick={() => event.todoId && onSelect(event.todoId)}
                    >
                      {event.title}
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <aside className="w-52 shrink-0 rounded-[10px] border border-[var(--hairline)] bg-black/20 p-2.5">
        <div className="section-label mb-2 px-1">Drop onto a day</div>
        <div className="scroll-thin max-h-full space-y-0.5 overflow-auto">
          {undated.map((todo) => (
            <div
              key={todo.id}
              draggable
              onDragStart={(event) => event.dataTransfer.setData("text/stash-todo", todo.id)}
              className="cursor-grab rounded-md px-2 py-1.5 text-[13px] hover:bg-white/5 active:cursor-grabbing"
            >
              {todo.title}
            </div>
          ))}
          {undated.length === 0 && (
            <div className="px-1 text-[12px] text-[var(--muted)]">Inbox, Anytime, and Someday to-dos appear here.</div>
          )}
        </div>
      </aside>
    </div>
  );
}
