"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createOrg,
  createTodo,
  googleConnect,
  googleDisconnect,
  loadCalendar,
  loadPage,
  loadWorkspace,
  patchTodo,
  removeTodo,
  savePage,
} from "../lib/client";
import { defaultWhenForList, formatDayHeading, todayIso } from "../lib/dates";
import { inList } from "../lib/lists";
import { loadSettings, saveSettings, type CalMode, type StashSettings } from "../lib/settings";
import type {
  CalendarEvent,
  ChecklistItem,
  ListId,
  PageBlock,
  RepeatRule,
  Todo,
  ViewId,
  WhenKind,
  Workspace,
} from "../lib/types";
import { CalendarView } from "./CalendarView";
import { CommandPalette } from "./CommandPalette";
import { PageEditor } from "./PageEditor";
import { SettingsPanel } from "./SettingsPanel";

const LISTS: { id: ListId; label: string; key: string }[] = [
  { id: "inbox", label: "Inbox", key: "1" },
  { id: "today", label: "Today", key: "2" },
  { id: "upcoming", label: "Upcoming", key: "3" },
  { id: "anytime", label: "Anytime", key: "4" },
  { id: "someday", label: "Someday", key: "5" },
  { id: "logbook", label: "Logbook", key: "6" },
];

function whenLabel(todo: Todo): string {
  if (todo.whenKind === "today") return "Today";
  if (todo.whenKind === "evening") return "This Evening";
  if (todo.whenKind === "someday") return "Someday";
  if (todo.whenKind === "anytime") return "Anytime";
  if (todo.whenKind === "date" && todo.whenDate) return todo.whenDate;
  return "Inbox";
}

export function StashApp() {
  const [data, setData] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewId>("today");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [palette, setPalette] = useState(false);
  const [page, setPage] = useState<{ todoId: string; title: string; blocks: PageBlock[] } | null>(
    null,
  );
  const [settings, setSettings] = useState<StashSettings>(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [calMode, setCalMode] = useState<CalMode>(() => loadSettings().calendarDefault);
  const [calCursor, setCalCursor] = useState(() => new Date());
  const [calEvents, setCalEvents] = useState<CalendarEvent[]>([]);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      const workspace = await loadWorkspace();
      setData(workspace);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Stash");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.appearance;
  }, [settings.appearance]);

  useEffect(() => {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js");
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gcal = params.get("gcal");
    if (gcal === "connected") setNotice("Google Calendar connected");
    if (gcal === "error") setNotice("Google Calendar could not connect");
    if (gcal) window.history.replaceState({}, "", "/");
  }, []);

  const todos = data?.todos ?? [];
  const today = todayIso();
  const visible = useMemo(() => {
    if (projectId) return todos.filter((todo) => todo.projectId === projectId);
    if (view === "calendar") return todos;
    return todos.filter((todo) => inList(todo, view, today));
  }, [todos, projectId, view, today]);

  const selected = todos.find((todo) => todo.id === selectedId) ?? null;

  useEffect(() => {
    if (view !== "calendar" || !data) return;
    const start = new Date(calCursor.getFullYear(), calCursor.getMonth(), 1);
    const end = new Date(calCursor.getFullYear(), calCursor.getMonth() + 1, 0);
    void loadCalendar(start.toISOString().slice(0, 10), end.toISOString().slice(0, 10)).then(
      (result) => setCalEvents(result.events),
    );
  }, [view, calCursor, data]);

  const replaceTodo = useCallback((todo: Todo) => {
    setData((current) => {
      if (!current) return current;
      const exists = current.todos.some((item) => item.id === todo.id);
      const nextTodos = exists
        ? current.todos.map((item) => (item.id === todo.id ? todo : item))
        : [todo, ...current.todos];
      const counts = {
        inbox: nextTodos.filter((item) => inList(item, "inbox")).length,
        today: nextTodos.filter((item) => inList(item, "today")).length,
        upcoming: nextTodos.filter((item) => inList(item, "upcoming")).length,
        anytime: nextTodos.filter((item) => inList(item, "anytime")).length,
        someday: nextTodos.filter((item) => inList(item, "someday")).length,
        logbook: nextTodos.filter((item) => inList(item, "logbook")).length,
      };
      return { ...current, todos: nextTodos, counts };
    });
  }, []);

  async function addTodo(title = "", when?: { whenKind?: WhenKind; whenDate?: string | null; evening?: boolean }) {
    const fallback = projectId
      ? { whenKind: "anytime" as const, whenDate: null, evening: false }
      : view === "inbox" || view === "calendar"
        ? defaultWhenForList(settings.whenDefault)
        : defaultWhenForList(view);
    const todo = await createTodo({
      title: title || "New To-Do",
      projectId,
      whenKind: when?.whenKind ?? fallback.whenKind,
      whenDate: when?.whenDate ?? fallback.whenDate,
      evening: when?.evening ?? fallback.evening,
    });
    replaceTodo(todo);
    setSelectedId(todo.id);
    setTimeout(() => titleRef.current?.focus(), 0);
  }

  async function mutate(id: string, body: Parameters<typeof patchTodo>[1]) {
    const todo = await patchTodo(id, body);
    replaceTodo(todo);
    if (view === "calendar") {
      const start = new Date(calCursor.getFullYear(), calCursor.getMonth(), 1);
      const end = new Date(calCursor.getFullYear(), calCursor.getMonth() + 1, 0);
      const result = await loadCalendar(start.toISOString().slice(0, 10), end.toISOString().slice(0, 10));
      setCalEvents(result.events);
    }
    return todo;
  }

  async function openPage(todo: Todo) {
    const loaded = await loadPage(todo.id);
    setPage(loaded);
    replaceTodo({ ...todo, hasPage: true });
  }

  function queuePageSave(todoId: string, blocks: PageBlock[]) {
    setPage((current) => (current ? { ...current, blocks } : current));
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void savePage(todoId, blocks);
    }, 400);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette(true);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        void addTodo();
        return;
      }
      if (event.key === "Escape") {
        setPalette(false);
        setPage(null);
        return;
      }
      if (typing) return;
      if (event.key === "n") {
        event.preventDefault();
        void addTodo();
      }
      if (event.key === "/" || (event.metaKey && event.key === "f")) {
        event.preventDefault();
        setPalette(true);
      }
      if (event.key >= "1" && event.key <= "6") {
        setProjectId(null);
        setView(LISTS[Number(event.key) - 1].id);
      }
      if (event.key === "c") {
        setProjectId(null);
        setView("calendar");
      }
      if (!selected) return;
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        void mutate(selected.id, { completed: !selected.completedAt });
      }
      if (event.key === "t") void mutate(selected.id, { whenKind: "today" });
      if (event.key === "e") void mutate(selected.id, { whenKind: "evening" });
      if (event.key === "s") void mutate(selected.id, { whenKind: "someday" });
      if (event.key === "a") void mutate(selected.id, { whenKind: "anytime" });
      if (event.key === "i") void mutate(selected.id, { whenKind: "inbox" });
      if (event.key === "p") void openPage(selected);
      if (event.key === "Backspace" && event.metaKey) {
        event.preventDefault();
        void removeTodo(selected.id).then(() => {
          setSelectedId(null);
          void refresh();
        });
      }
      if (event.key === "ArrowDown" || event.key === "j") {
        const index = visible.findIndex((todo) => todo.id === selected.id);
        const next = visible[Math.min(visible.length - 1, index + 1)];
        if (next) setSelectedId(next.id);
      }
      if (event.key === "ArrowUp" || event.key === "k") {
        const index = visible.findIndex((todo) => todo.id === selected.id);
        const next = visible[Math.max(0, index - 1)];
        if (next) setSelectedId(next.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const groups = useMemo(() => {
    if (view === "today") {
      return [
        { title: "Today", items: visible.filter((todo) => !todo.evening && todo.whenKind !== "evening") },
        { title: "This Evening", items: visible.filter((todo) => todo.evening || todo.whenKind === "evening") },
      ];
    }
    if (view === "upcoming") {
      const map = new Map<string, Todo[]>();
      for (const todo of visible) {
        const key = todo.whenDate || "Later";
        map.set(key, [...(map.get(key) ?? []), todo]);
      }
      return [...map.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, items]) => ({ title: formatDayHeading(date, today), items }));
    }
    return [{ title: "", items: visible }];
  }, [view, visible, today]);

  if (error) {
    return (
      <div className="stash-shell grid min-h-full place-items-center p-8 text-center">
        <div>
          <h1 className="text-xl font-semibold">Stash</h1>
          <p className="mt-2 max-w-sm text-[var(--muted)]">
            This private app needs a signed-in Cursor viewer. There is no separate login.
          </p>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="stash-shell grid min-h-full place-items-center text-[var(--muted)]">Opening Stash…</div>
    );
  }

  function patchSettings(patch: Partial<StashSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
    if (patch.appearance) document.documentElement.dataset.theme = next.appearance;
    if (patch.calendarDefault) setCalMode(next.calendarDefault);
  }

  return (
    <div className="stash-shell h-dvh overflow-hidden" data-theme={settings.appearance}>
      <div className="stash-window backdrop-blur-2xl">
        <div className="command-bar" onClick={() => setPalette(true)}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-[var(--muted)]">
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" />
            <path d="M10.5 10.5 14 14" stroke="currentColor" strokeLinecap="round" />
          </svg>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={() => setPalette(true)}
            onClick={() => setPalette(true)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                const title = draft.trim();
                setDraft("");
                void addTodo(title);
              }
            }}
            placeholder="Search or create a to-do"
            readOnly
          />
          <span className="kbd">⌘K</span>
        </div>
        <div className="flex min-h-0 flex-1">
      <aside className="flex w-[196px] shrink-0 flex-col border-r border-[var(--hairline)] px-2 py-3 pb-10">
        <div className="mb-3 px-2">
          <div className="text-[13px] font-medium tracking-tight">Stash</div>
          <div className="truncate text-[11px] text-[var(--muted)]">
            {data.me.simulated ? "Local preview (simulated viewer)" : data.me.name || "Signed in"}
          </div>
        </div>
        <nav className="space-y-px">
          {LISTS.map((list) => (
            <button
              key={list.id}
              type="button"
              onClick={() => {
                setProjectId(null);
                setView(list.id);
              }}
              className={`flex h-8 w-full items-center justify-between rounded-[8px] px-2 text-left text-[13px] ${
                view === list.id && !projectId ? "row-selected" : "row-hover"
              }`}
            >
              <span>{list.label}</span>
              <span className="text-[11px] tabular-nums text-[var(--faint)]">{data.counts[list.id] || ""}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setProjectId(null);
              setView("calendar");
            }}
            className={`flex h-8 w-full items-center rounded-[8px] px-2 text-left text-[13px] ${
              view === "calendar" ? "row-selected" : "row-hover"
            }`}
          >
            Calendar
          </button>
        </nav>
        <div className="section-label mt-4 px-2">Areas</div>
        <div className="scroll-thin mt-1 flex-1 space-y-3 overflow-auto">
          {data.areas.map((area) => (
            <div key={area.id}>
              <div className="px-2 py-1 text-[12px] text-[var(--muted)]">{area.title}</div>
              {data.projects
                .filter((project) => project.areaId === area.id)
                .map((project) => (
                  <button
                    key={project.id}
                    onClick={() => {
                      setView("anytime");
                      setProjectId(project.id);
                    }}
                    className={`block h-8 w-full truncate rounded-[8px] px-2 text-left text-[13px] ${
                      projectId === project.id ? "row-selected" : "row-hover"
                    }`}
                  >
                    {project.title}
                  </button>
                ))}
            </div>
          ))}
          {data.projects.filter((project) => !project.areaId).map((project) => (
            <button
              key={project.id}
              onClick={() => {
                setView("anytime");
                setProjectId(project.id);
              }}
              className={`block h-8 w-full truncate rounded-[8px] px-2 text-left text-[13px] ${
                projectId === project.id ? "row-selected" : "row-hover"
              }`}
            >
              {project.title}
            </button>
          ))}
        </div>
        <div className="mt-auto space-y-1 px-1 pt-2">
          <div className="flex gap-1">
            <button
              type="button"
              className="flex-1 rounded-[8px] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-white/5"
              onClick={async () => {
                const title = window.prompt("Area name");
                if (!title) return;
                await createOrg("area", title);
                await refresh();
              }}
            >
              New Area
            </button>
            <button
              type="button"
              className="flex-1 rounded-[8px] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-white/5"
              onClick={async () => {
                const title = window.prompt("Project name");
                if (!title) return;
                await createOrg("project", title, data.areas[0]?.id ?? null);
                await refresh();
              }}
            >
              New Project
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className={`flex h-8 w-full items-center gap-2 rounded-[8px] px-2 text-left text-[13px] ${
              settingsOpen ? "row-selected" : "row-hover"
            }`}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-[var(--muted)]">
              <circle cx="8" cy="8" r="2.2" stroke="currentColor" />
              <path
                d="M8 1.7v1.4M8 12.9v1.4M1.7 8h1.4M12.9 8h1.4M3.4 3.4l1 .9M11.6 11.7l1 .9M12.6 3.4l-1 .9M4.4 11.7l-1 .9"
                stroke="currentColor"
                strokeLinecap="round"
              />
            </svg>
            Settings
          </button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col px-5 py-4">
        {view === "calendar" && !projectId ? (
          <CalendarView
            mode={calMode}
            cursor={calCursor}
            events={calEvents}
            todos={todos}
            onCursor={setCalCursor}
            onMode={setCalMode}
            onDrop={(todoId, date) => void mutate(todoId, { whenKind: "date", whenDate: date })}
            onComplete={(todoId, completed) => void mutate(todoId, { completed })}
            onSelect={setSelectedId}
          />
        ) : (
          <>
            <div className="mb-2 flex items-end justify-between">
              <h1 className="text-[20px] font-medium tracking-tight">
                {projectId
                  ? data.projects.find((project) => project.id === projectId)?.title
                  : LISTS.find((list) => list.id === view)?.label}
              </h1>
              <div className="flex items-center gap-2 text-[12px] text-[var(--muted)]">
                <span className="kbd">N</span> new
                <span className="kbd">⌘K</span> find
              </div>
            </div>
            <form
              className="mb-2"
              onSubmit={(event) => {
                event.preventDefault();
                const title = draft.trim();
                setDraft("");
                void addTodo(title);
              }}
            >
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="New to-do"
                className="h-8 w-full rounded-[8px] border border-[var(--hairline)] bg-white/[0.03] px-2.5 outline-none placeholder:text-[var(--faint)]"
              />
            </form>
            <div className="scroll-thin flex-1 overflow-auto">
              {groups.map((group) => (
                <section key={group.title || "list"} className="mb-4">
                  {group.title && (
                    <div className="mb-1 text-[12px] font-medium text-[var(--muted)]">{group.title}</div>
                  )}
                  {group.items.map((todo) => (
                    <div
                      key={todo.id}
                      draggable
                      onDragStart={(event) => event.dataTransfer.setData("text/stash-todo", todo.id)}
                      onClick={() => setSelectedId(todo.id)}
                      className={`flex h-8 items-center gap-2 rounded-[8px] px-2 ${
                        selectedId === todo.id ? "row-selected" : "row-hover"
                      }`}
                    >
                      <button
                        className="checkbox"
                        data-on={todo.completedAt ? "true" : "false"}
                        onClick={(event) => {
                          event.stopPropagation();
                          void mutate(todo.id, { completed: !todo.completedAt });
                        }}
                      />
                      <div className={`min-w-0 flex-1 truncate ${todo.completedAt ? "text-[var(--muted)] line-through" : ""}`}>
                        {todo.title}
                      </div>
                      {todo.projectTitle && (
                        <span className="truncate text-[11px] text-[var(--faint)]">{todo.projectTitle}</span>
                      )}
                      {todo.hasPage && <span className="text-[11px] text-[var(--muted)]">Page</span>}
                    </div>
                  ))}
                  {group.items.length === 0 && (
                    <div className="px-2 py-6 text-[13px] text-[var(--muted)]">Nothing here yet.</div>
                  )}
                </section>
              ))}
            </div>
          </>
        )}
      </main>

      <aside className="flex w-[300px] shrink-0 flex-col border-l border-[var(--hairline)] bg-black/15 p-3">
        {selected ? (
          <>
            <input
              ref={titleRef}
              value={selected.title}
              onChange={(event) => {
                const title = event.target.value;
                setData((current) =>
                  current
                    ? {
                        ...current,
                        todos: current.todos.map((todo) =>
                          todo.id === selected.id ? { ...todo, title } : todo,
                        ),
                      }
                    : current,
                );
              }}
              onBlur={(event) => void mutate(selected.id, { title: event.target.value })}
              className="bg-transparent text-[18px] font-medium outline-none"
            />
            <div className="mt-3 text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">When</div>
            <div className="mt-1 flex flex-wrap gap-1">
              {(
                [
                  ["inbox", "Inbox"],
                  ["today", "Today"],
                  ["evening", "Evening"],
                  ["anytime", "Anytime"],
                  ["someday", "Someday"],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  onClick={() => void mutate(selected.id, { whenKind: kind })}
                  className="chip"
                  data-on={
                    whenLabel(selected).toLowerCase().includes(label.toLowerCase()) ||
                    selected.whenKind === kind
                      ? "true"
                      : "false"
                  }
                >
                  {label}
                </button>
              ))}
              <input
                type="date"
                value={selected.whenDate ?? ""}
                onChange={(event) =>
                  void mutate(selected.id, {
                    whenKind: "date",
                    whenDate: event.target.value || todayIso(),
                  })
                }
                className="rounded-full border border-white/10 bg-transparent px-2 py-0.5 text-[12px]"
              />
            </div>
            <label className="mt-3 flex items-center justify-between text-[12px] text-[var(--muted)]">
              Repeat
              <select
                value={selected.repeatRule}
                onChange={(event) =>
                  void mutate(selected.id, { repeatRule: event.target.value as RepeatRule })
                }
                className="rounded-md border border-white/10 bg-transparent px-2 py-1 text-[var(--text)]"
              >
                <option value="none">None</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </label>
            {selected.repeatRule !== "none" && (
              <label className="mt-2 flex items-center gap-2 text-[12px]">
                <input
                  type="checkbox"
                  checked={selected.repeatAfterCompletion}
                  onChange={(event) =>
                    void mutate(selected.id, { repeatAfterCompletion: event.target.checked })
                  }
                />
                After completion
              </label>
            )}
            <div className="mt-3 text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Notes</div>
            <textarea
              value={selected.notes}
              onChange={(event) => {
                const notes = event.target.value;
                setData((current) =>
                  current
                    ? {
                        ...current,
                        todos: current.todos.map((todo) =>
                          todo.id === selected.id ? { ...todo, notes } : todo,
                        ),
                      }
                    : current,
                );
              }}
              onBlur={(event) => void mutate(selected.id, { notes: event.target.value })}
              className="mt-1 min-h-[80px] resize-y rounded-xl border border-white/10 bg-white/4 p-2 outline-none"
            />
            <div className="mt-3 flex items-center justify-between">
              <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Checklist</div>
              <button
                className="text-[12px] text-[var(--muted)]"
                onClick={() => {
                  const items: ChecklistItem[] = [
                    ...selected.checklist,
                    {
                      id: crypto.randomUUID(),
                      kind: "item",
                      title: "",
                      checked: false,
                      position: selected.checklist.length,
                    },
                  ];
                  void mutate(selected.id, { checklist: items });
                }}
              >
                Add item
              </button>
            </div>
            <div className="mt-1 space-y-1">
              {selected.checklist.map((item, index) => (
                <div key={item.id} className="flex items-center gap-2">
                  {item.kind === "item" ? (
                    <button
                      className="checkbox"
                      data-on={item.checked ? "true" : "false"}
                      onClick={() => {
                        const checklist = selected.checklist.map((row, i) =>
                          i === index ? { ...row, checked: !row.checked } : row,
                        );
                        void mutate(selected.id, { checklist });
                      }}
                    />
                  ) : (
                    <span className="w-4 text-[10px] text-[var(--muted)]">H</span>
                  )}
                  <input
                    value={item.title}
                    onChange={(event) => {
                      const checklist = selected.checklist.map((row, i) =>
                        i === index ? { ...row, title: event.target.value } : row,
                      );
                      setData((current) =>
                        current
                          ? {
                              ...current,
                              todos: current.todos.map((todo) =>
                                todo.id === selected.id ? { ...todo, checklist } : todo,
                              ),
                            }
                          : current,
                      );
                    }}
                    onBlur={() => void mutate(selected.id, { checklist: selected.checklist })}
                    className="flex-1 bg-transparent outline-none"
                    placeholder={item.kind === "heading" ? "Heading" : "Checklist item"}
                  />
                </div>
              ))}
              <button
                className="text-[12px] text-[var(--muted)]"
                onClick={() => {
                  const checklist: ChecklistItem[] = [
                    ...selected.checklist,
                    {
                      id: crypto.randomUUID(),
                      kind: "heading",
                      title: "Heading",
                      checked: false,
                      position: selected.checklist.length,
                    },
                  ];
                  void mutate(selected.id, { checklist });
                }}
              >
                Add heading
              </button>
            </div>
            <button
              type="button"
              onClick={() => void openPage(selected)}
              className="mt-4 flex h-8 items-center justify-center gap-2 rounded-[8px] border border-[var(--hairline)] text-[13px] hover:bg-white/5"
              title="Open page"
            >
              <span>📄</span> {selected.hasPage ? "Open page" : "Create page"}
            </button>
            <select
              value={selected.projectId ?? ""}
              onChange={(event) =>
                void mutate(selected.id, { projectId: event.target.value || null })
              }
              className="mt-3 rounded-xl border border-white/10 bg-transparent px-2 py-2"
            >
              <option value="">No project</option>
              {data.projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.title}
                </option>
              ))}
            </select>
          </>
        ) : (
          <div className="text-[13px] text-[var(--muted)]">
            Select a to-do. Keyboard: N new, T today, E evening, S someday, ⌘Enter complete, P page, C
            calendar.
          </div>
        )}
        <div className="mt-auto space-y-2 pt-4 text-[12px] text-[var(--muted)]">
          {notice && <div>{notice}</div>}
        </div>
      </aside>
        </div>
      </div>

      <CommandPalette
        open={palette}
        todos={todos}
        onClose={() => setPalette(false)}
        onNew={(title) => void addTodo(title)}
        onOpen={(id) => {
          setSelectedId(id);
          const todo = todos.find((item) => item.id === id);
          if (todo?.projectId) setProjectId(todo.projectId);
        }}
        onGo={(next) => {
          setProjectId(null);
          setView(next);
        }}
      />
      {page && (
        <PageEditor
          title={page.title}
          blocks={page.blocks}
          onChange={(blocks) => queuePageSave(page.todoId, blocks)}
          onClose={() => setPage(null)}
        />
      )}
      <SettingsPanel
        open={settingsOpen}
        settings={settings}
        google={data.google}
        onChange={patchSettings}
        onClose={() => setSettingsOpen(false)}
        onConnect={async () => {
          const result = await googleConnect(window.location.origin);
          window.location.href = result.url;
        }}
        onDisconnect={async () => {
          await googleDisconnect();
          await refresh();
        }}
      />
    </div>
  );
}
