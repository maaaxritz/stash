"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { ListId, Todo, ViewId } from "../lib/types";

const LISTS: { id: ViewId; label: string }[] = [
  { id: "inbox", label: "Go to Inbox" },
  { id: "today", label: "Go to Today" },
  { id: "upcoming", label: "Go to Upcoming" },
  { id: "anytime", label: "Go to Anytime" },
  { id: "someday", label: "Go to Someday" },
  { id: "logbook", label: "Go to Logbook" },
  { id: "calendar", label: "Go to Calendar" },
];

export function CommandPalette({
  open,
  todos,
  onClose,
  onNew,
  onOpen,
  onGo,
}: {
  open: boolean;
  todos: Todo[];
  onClose: () => void;
  onNew: (title: string) => void;
  onOpen: (id: string) => void;
  onGo: (view: ViewId) => void;
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [
      { id: "new", kind: "action" as const, label: query ? `New to-do “${query}”` : "New to-do" },
      ...LISTS.filter((list) => !q || list.label.toLowerCase().includes(q)).map((list) => ({
        id: list.id,
        kind: "list" as const,
        label: list.label,
      })),
      ...todos
        .filter((todo) => !q || todo.title.toLowerCase().includes(q))
        .slice(0, 12)
        .map((todo) => ({ id: todo.id, kind: "todo" as const, label: todo.title || "Untitled" })),
    ];
  }, [query, todos]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  if (!open) return null;

  function run(index = active) {
    const item = items[index];
    if (!item) return;
    if (item.kind === "action") onNew(query.trim());
    else if (item.kind === "list") onGo(item.id as ListId | "calendar");
    else onOpen(item.id);
    onClose();
  }

  const overlay = (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[16vh]">
      <button type="button" className="absolute inset-0 bg-black/45" onClick={onClose} aria-label="Close" />
      <div className="panel relative w-full max-w-[560px] overflow-hidden rounded-[12px] backdrop-blur-2xl">
        <div className="command-bar">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-[var(--muted)]">
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" />
            <path d="M10.5 10.5 14 14" stroke="currentColor" strokeLinecap="round" />
          </svg>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((n) => Math.min(n + 1, items.length - 1));
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((n) => Math.max(n - 1, 0));
              }
              if (event.key === "Enter") {
                event.preventDefault();
                run();
              }
              if (event.key === "Escape") onClose();
            }}
            placeholder="Search or create…"
          />
          <span className="kbd">esc</span>
        </div>
        <div className="max-h-80 overflow-auto p-1.5">
          {items.map((item, index) => (
            <button
              key={`${item.kind}-${item.id}-${item.label}`}
              type="button"
              className={`flex h-8 w-full items-center justify-between rounded-[8px] px-2.5 text-left ${
                index === active ? "row-selected" : ""
              }`}
              onMouseEnter={() => setActive(index)}
              onClick={() => run(index)}
            >
              <span className="truncate text-[13px]">{item.label}</span>
              <span className="text-[11px] text-[var(--muted)]">
                {item.kind === "action" ? "Create" : item.kind === "list" ? "List" : "To-Do"}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
  if (typeof document === "undefined") return overlay;
  return createPortal(overlay, document.body);
}
