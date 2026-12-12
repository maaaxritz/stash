export type Appearance = "raycast" | "solid";
export type CalMode = "day" | "three" | "week" | "month";
export type WhenDefault = "inbox" | "today" | "anytime";

export type StashSettings = {
  appearance: Appearance;
  calendarDefault: CalMode;
  whenDefault: WhenDefault;
};

const KEY = "stash-settings";

export const DEFAULT_SETTINGS: StashSettings = {
  appearance: "raycast",
  calendarDefault: "month",
  whenDefault: "inbox",
};

export function loadSettings(): StashSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StashSettings>;
    return {
      appearance: parsed.appearance === "solid" ? "solid" : "raycast",
      calendarDefault:
        parsed.calendarDefault === "day" ||
        parsed.calendarDefault === "three" ||
        parsed.calendarDefault === "week" ||
        parsed.calendarDefault === "month"
          ? parsed.calendarDefault
          : "month",
      whenDefault:
        parsed.whenDefault === "today" || parsed.whenDefault === "anytime"
          ? parsed.whenDefault
          : "inbox",
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: StashSettings): void {
  window.localStorage.setItem(KEY, JSON.stringify(settings));
}
