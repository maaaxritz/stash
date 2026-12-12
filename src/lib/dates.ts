import type { RepeatRule, WhenKind } from "./types";

export function todayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const text = String(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

export function addRepeat(dateIso: string, rule: RepeatRule, from = dateIso): string {
  const source = rule === "none" ? dateIso : from;
  const [y, m, d] = source.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (rule === "daily") date.setUTCDate(date.getUTCDate() + 1);
  if (rule === "weekly") date.setUTCDate(date.getUTCDate() + 7);
  if (rule === "monthly") date.setUTCMonth(date.getUTCMonth() + 1);
  if (rule === "yearly") date.setUTCFullYear(date.getUTCFullYear() + 1);
  return date.toISOString().slice(0, 10);
}

export function defaultWhenForList(list: string): {
  whenKind: WhenKind;
  whenDate: string | null;
  evening: boolean;
} {
  const today = todayIso();
  if (list === "today") return { whenKind: "today", whenDate: today, evening: false };
  if (list === "evening") return { whenKind: "evening", whenDate: today, evening: true };
  if (list === "someday") return { whenKind: "someday", whenDate: null, evening: false };
  if (list === "anytime") return { whenKind: "anytime", whenDate: null, evening: false };
  if (list === "upcoming") return { whenKind: "date", whenDate: today, evening: false };
  return { whenKind: "inbox", whenDate: null, evening: false };
}

export function formatDayHeading(iso: string, today = todayIso()): string {
  if (iso === today) return "Today";
  const date = new Date(`${iso}T12:00:00`);
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}
