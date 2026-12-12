"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BlockType, PageBlock } from "../lib/types";

const SLASH: { type: BlockType; label: string; hint: string }[] = [
  { type: "text", label: "Text", hint: "Plain paragraph" },
  { type: "heading", label: "Heading", hint: "Large title" },
  { type: "divider", label: "Divider", hint: "Horizontal rule" },
  { type: "checklist", label: "Checklist", hint: "To-do row" },
  { type: "bullet", label: "Bullet list", hint: "Unordered" },
  { type: "numbered", label: "Numbered list", hint: "Ordered" },
  { type: "quote", label: "Quote", hint: "Emphasis" },
  { type: "callout", label: "Callout", hint: "Highlighted note" },
  { type: "toggle", label: "Toggle", hint: "Collapsed details" },
  { type: "code", label: "Code", hint: "Monospace" },
  { type: "image", label: "Image", hint: "Placeholder" },
];

function newBlock(type: BlockType, text = ""): PageBlock {
  return {
    id: crypto.randomUUID(),
    type,
    text,
    level: type === "heading" ? 1 : undefined,
    checked: type === "checklist" ? false : undefined,
    collapsed: type === "toggle" ? false : undefined,
    tone: type === "callout" ? "note" : undefined,
    language: type === "code" ? "text" : undefined,
  };
}

export function PageEditor({
  title,
  blocks: initial,
  onChange,
  onClose,
}: {
  title: string;
  blocks: PageBlock[];
  onChange: (blocks: PageBlock[]) => void;
  onClose: () => void;
}) {
  const [blocks, setBlocks] = useState(initial);
  const [slash, setSlash] = useState<{ index: number; query: string } | null>(null);
  const [active, setActive] = useState(0);
  const refs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  function commit(next: PageBlock[]) {
    setBlocks(next);
    onChange(next);
  }

  const filtered = useMemo(() => {
    if (!slash) return SLASH;
    const q = slash.query.toLowerCase();
    return SLASH.filter((item) => item.label.toLowerCase().includes(q) || item.type.includes(q));
  }, [slash]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (slash) {
          event.preventDefault();
          setSlash(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, slash]);

  function update(index: number, patch: Partial<PageBlock>) {
    commit(blocks.map((block, i) => (i === index ? { ...block, ...patch } : block)));
  }

  function insert(index: number, type: BlockType, replace = false) {
    const next = [...blocks];
    const block = newBlock(type, replace ? "" : "");
    if (replace) next[index] = block;
    else next.splice(index + 1, 0, block);
    commit(next);
    setSlash(null);
    setTimeout(() => refs.current[block.id]?.focus(), 0);
  }

  function onKey(index: number, event: React.KeyboardEvent<HTMLElement>, block: PageBlock) {
    if (event.key === "/" && block.text === "") {
      setSlash({ index, query: "" });
      return;
    }
    if (slash && event.key === "ArrowDown") {
      event.preventDefault();
      setActive((n) => Math.min(n + 1, filtered.length - 1));
      return;
    }
    if (slash && event.key === "ArrowUp") {
      event.preventDefault();
      setActive((n) => Math.max(n - 1, 0));
      return;
    }
    if (slash && event.key === "Enter") {
      event.preventDefault();
      const item = filtered[active] ?? filtered[0];
      if (item) insert(index, item.type, true);
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && block.type !== "code") {
      event.preventDefault();
      insert(index, block.type === "heading" ? "text" : block.type);
    }
    if (event.key === "Backspace" && block.text === "" && blocks.length > 1) {
      event.preventDefault();
      const next = blocks.filter((_, i) => i !== index);
      commit(next);
      const prev = next[Math.max(0, index - 1)];
      setTimeout(() => refs.current[prev.id]?.focus(), 0);
    }
  }

  const overlay = (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6">
      <button type="button" className="absolute inset-0 bg-black/55" onClick={onClose} aria-label="Close page" />
      <div className="panel relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[12px] backdrop-blur-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div>
            <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Page</div>
            <div className="text-[15px] font-medium">{title || "Untitled"}</div>
          </div>
          <button className="rounded-lg px-2 py-1 text-[var(--muted)] hover:bg-white/5" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="scroll-thin relative flex-1 overflow-auto px-6 py-5">
          {blocks.map((block, index) => (
            <div key={block.id} className="group relative py-0.5">
              {block.type === "divider" ? (
                <button className="my-3 h-px w-full bg-white/10" onClick={() => setSlash({ index, query: "" })} />
              ) : block.type === "image" ? (
                <div className="my-2 flex h-28 items-center justify-center rounded-xl border border-dashed border-white/15 text-[var(--muted)]">
                  Image placeholder
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  {block.type === "checklist" && (
                    <button
                      className="checkbox mt-1.5"
                      data-on={block.checked ? "true" : "false"}
                      onClick={() => update(index, { checked: !block.checked })}
                    />
                  )}
                  {block.type === "bullet" && <span className="mt-1.5 w-4 text-center text-[var(--muted)]">•</span>}
                  {block.type === "numbered" && (
                    <span className="mt-1.5 w-4 text-right text-[11px] text-[var(--muted)]">{index + 1}.</span>
                  )}
                  {block.type === "toggle" && (
                    <button className="mt-1 text-[var(--muted)]" onClick={() => update(index, { collapsed: !block.collapsed })}>
                      {block.collapsed ? "▸" : "▾"}
                    </button>
                  )}
                  <textarea
                    ref={(node) => {
                      refs.current[block.id] = node;
                    }}
                    value={block.text}
                    rows={Math.max(1, block.text.split("\n").length)}
                    placeholder={block.type === "heading" ? "Heading" : "Type / for blocks"}
                    onChange={(event) => {
                      const text = event.currentTarget.value;
                      update(index, { text });
                      if (text.startsWith("/")) setSlash({ index, query: text.slice(1) });
                      else if (slash?.index === index) setSlash(null);
                    }}
                    onKeyDown={(event) => onKey(index, event, block)}
                    className={`min-h-[1.4em] w-full flex-1 resize-none bg-transparent outline-none ${
                      block.type === "heading"
                        ? "text-[22px] font-semibold tracking-tight"
                        : block.type === "quote"
                          ? "border-l-2 border-white/20 pl-3 text-[var(--muted)] italic"
                          : block.type === "callout"
                            ? "rounded-lg bg-[var(--accent-soft)] px-3 py-2"
                            : block.type === "code"
                              ? "rounded-lg bg-black/40 px-3 py-2 font-mono text-[12px]"
                              : ""
                    }`}
                  />
                </div>
              )}
              {slash?.index === index && (
                <div className="panel absolute left-6 top-8 z-20 w-64 overflow-hidden rounded-xl">
                  {filtered.length === 0 && <div className="px-3 py-2 text-[var(--muted)]">No blocks</div>}
                  {filtered.map((item, i) => (
                    <button
                      key={item.type}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left ${i === active ? "bg-white/8" : ""}`}
                      onMouseDown={(event) => {
                        event.preventDefault();
                        insert(index, item.type, true);
                      }}
                    >
                      <span>{item.label}</span>
                      <span className="text-[11px] text-[var(--muted)]">{item.hint}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          <button
            className="mt-4 text-[12px] text-[var(--muted)]"
            onClick={() => insert(blocks.length - 1, "text")}
          >
            Type / for blocks
          </button>
        </div>
      </div>
    </div>
  );
  if (typeof document === "undefined") return overlay;
  return createPortal(overlay, document.body);
}
