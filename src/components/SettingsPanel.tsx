"use client";

import { createPortal } from "react-dom";
import type { Appearance, CalMode, StashSettings, WhenDefault } from "../lib/settings";
import type { GoogleStatus } from "../lib/types";

export function SettingsPanel({
  open,
  settings,
  google,
  onChange,
  onClose,
  onConnect,
  onDisconnect,
}: {
  open: boolean;
  settings: StashSettings;
  google: GoogleStatus;
  onChange: (patch: Partial<StashSettings>) => void;
  onClose: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  if (!open) return null;

  const overlay = (
    <div className="fixed inset-0 z-50 flex items-end justify-start p-4 sm:items-center sm:justify-center">
      <button type="button" className="absolute inset-0 bg-black/45" onClick={onClose} aria-label="Close settings" />
      <div className="panel relative w-full max-w-md overflow-hidden rounded-[12px] backdrop-blur-2xl">
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3">
          <div>
            <div className="text-[15px] font-medium tracking-tight">Settings</div>
            <div className="text-[12px] text-[var(--muted)]">Stash preferences for this device</div>
          </div>
          <button type="button" className="rounded-md px-2 py-1 text-[12px] text-[var(--muted)] hover:bg-white/5" onClick={onClose}>
            Done
          </button>
        </div>
        <div className="scroll-thin max-h-[70vh] space-y-5 overflow-auto px-4 py-4">
          <section>
            <div className="section-label mb-2">Appearance</div>
            <div className="seg">
              {(
                [
                  ["raycast", "Raycast"],
                  ["solid", "Solid dark"],
                ] as [Appearance, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-on={settings.appearance === id ? "true" : "false"}
                  onClick={() => onChange({ appearance: id })}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-[var(--muted)]">
              Raycast is the default: translucent panels, hairline borders, and command-bar density.
            </p>
          </section>
          <section>
            <div className="section-label mb-2">Calendar default view</div>
            <div className="seg flex-wrap">
              {(
                [
                  ["day", "1 day"],
                  ["three", "3 days"],
                  ["week", "Week"],
                  ["month", "Month"],
                ] as [CalMode, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-on={settings.calendarDefault === id ? "true" : "false"}
                  onClick={() => onChange({ calendarDefault: id })}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>
          <section>
            <div className="section-label mb-2">New to-do When</div>
            <div className="seg">
              {(
                [
                  ["inbox", "Inbox"],
                  ["today", "Today"],
                  ["anytime", "Anytime"],
                ] as [WhenDefault, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-on={settings.whenDefault === id ? "true" : "false"}
                  onClick={() => onChange({ whenDefault: id })}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-[var(--muted)]">
              Used when you capture from ⌘K or N while Inbox is open. Other lists still set When to match the list.
            </p>
          </section>
          <section>
            <div className="section-label mb-2">Google Calendar</div>
            {!google.configured ? (
              <p className="text-[13px] text-[var(--muted)]">
                Not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Apps → App Secrets.
              </p>
            ) : google.connected ? (
              <div className="flex items-center justify-between rounded-[10px] border border-[var(--hairline)] bg-black/20 px-3 py-2">
                <span className="text-[13px]">Connected</span>
                <button type="button" className="text-[12px] text-[var(--accent)]" onClick={onDisconnect}>
                  Disconnect
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-[10px] border border-[var(--hairline)] bg-black/20 px-3 py-2">
                <span className="text-[13px] text-[var(--muted)]">Not connected</span>
                <button type="button" className="text-[12px] text-[var(--text)]" onClick={onConnect}>
                  Connect
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return overlay;
  return createPortal(overlay, document.body);
}
