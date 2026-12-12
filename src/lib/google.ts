import { createHmac } from "node:crypto";
import { sql } from "./db";
import { parseIsoDate } from "./dates";
import type { CalendarEvent, Todo } from "./types";

const SCOPES = "https://www.googleapis.com/auth/calendar.events";

export function googleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

function clientId(): string {
  return process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
}

function clientSecret(): string {
  return process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
}

export function publicOriginFromRequest(request: Request, fallback?: string): string | null {
  const candidates = [fallback, request.headers.get("origin")];
  const referer = request.headers.get("referer");
  if (referer) {
    try {
      candidates.push(new URL(referer).origin);
    } catch {
      /* ignore */
    }
  }
  for (const value of candidates) {
    if (!value) continue;
    try {
      const url = new URL(value);
      if (url.protocol !== "http:" && url.protocol !== "https:") continue;
      if (url.protocol === "http:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
        continue;
      }
      return url.origin;
    } catch {
      /* ignore */
    }
  }
  return null;
}

function signState(payload: string): string {
  const sig = createHmac("sha256", clientSecret()).update(payload).digest("base64url");
  return `${Buffer.from(payload).toString("base64url")}.${sig}`;
}

function readState(state: string): { ownerId: string; origin: string } | null {
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const payload = Buffer.from(body, "base64url").toString("utf8");
  const expected = createHmac("sha256", clientSecret()).update(payload).digest("base64url");
  if (expected.length !== sig.length) return null;
  let same = 0;
  for (let i = 0; i < expected.length; i++) same |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (same !== 0) return null;
  try {
    const data = JSON.parse(payload) as { ownerId?: string; origin?: string; exp?: number };
    if (!data.ownerId || !data.origin || !data.exp) return null;
    if (data.exp < Date.now()) return null;
    return { ownerId: data.ownerId, origin: data.origin };
  } catch {
    return null;
  }
}

export function authUrl(ownerId: string, origin: string): string {
  const state = signState(
    JSON.stringify({ ownerId, origin, exp: Date.now() + 10 * 60 * 1000 }),
  );
  const redirectUri = `${origin}/api/google/callback`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId());
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", SCOPES);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", state);
  return url.toString();
}

export function parseOAuthState(state: string): { ownerId: string; origin: string } | null {
  return readState(state);
}

type TokenRow = {
  refresh_token: string;
  access_token: string;
  access_token_expires_at: Date | string;
  calendar_id: string;
};

export async function googleConnected(ownerId: string): Promise<boolean> {
  const rows = await sql("select owner_id from google_accounts where owner_id = $1", [ownerId]);
  return rows.length > 0;
}

async function saveTokens(
  ownerId: string,
  tokens: { refresh_token?: string; access_token: string; expires_in?: number },
  existingRefresh?: string,
): Promise<void> {
  const refresh = tokens.refresh_token || existingRefresh;
  if (!refresh) throw new Error("missing refresh token");
  const expires = new Date(Date.now() + Math.max(30, (tokens.expires_in ?? 3600) - 60) * 1000);
  await sql(
    `insert into google_accounts (owner_id, refresh_token, access_token, access_token_expires_at, updated_at)
     values ($1,$2,$3,$4, now())
     on conflict (owner_id) do update set
       refresh_token = excluded.refresh_token,
       access_token = excluded.access_token,
       access_token_expires_at = excluded.access_token_expires_at,
       updated_at = now()`,
    [ownerId, refresh, tokens.access_token, expires.toISOString()],
  );
}

export async function exchangeCode(ownerId: string, origin: string, code: string): Promise<void> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId(),
      client_secret: clientSecret(),
      redirect_uri: `${origin}/api/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) throw new Error("google token exchange failed");
  const tokens = (await response.json()) as {
    refresh_token?: string;
    access_token: string;
    expires_in?: number;
  };
  await saveTokens(ownerId, tokens);
}

async function accessToken(ownerId: string): Promise<{ token: string; calendarId: string } | null> {
  const rows = await sql<TokenRow>(
    "select refresh_token, access_token, access_token_expires_at, calendar_id from google_accounts where owner_id = $1",
    [ownerId],
  );
  const row = rows[0];
  if (!row) return null;
  const expiry =
    row.access_token_expires_at instanceof Date
      ? row.access_token_expires_at.getTime()
      : new Date(row.access_token_expires_at).getTime();
  if (expiry > Date.now() + 15_000) {
    return { token: row.access_token, calendarId: row.calendar_id };
  }
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: row.refresh_token,
      client_id: clientId(),
      client_secret: clientSecret(),
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) return null;
  const tokens = (await response.json()) as { access_token: string; expires_in?: number };
  await saveTokens(ownerId, tokens, row.refresh_token);
  return { token: tokens.access_token, calendarId: row.calendar_id };
}

export async function disconnectGoogle(ownerId: string): Promise<void> {
  await sql("delete from google_accounts where owner_id = $1", [ownerId]);
}

export async function listGoogleEvents(
  ownerId: string,
  from: string,
  to: string,
): Promise<CalendarEvent[]> {
  if (!googleConfigured()) return [];
  const auth = await accessToken(ownerId);
  if (!auth) return [];
  const url = new URL(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events`,
  );
  url.searchParams.set("timeMin", `${from}T00:00:00Z`);
  url.searchParams.set("timeMax", `${to}T23:59:59Z`);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "250");
  const response = await fetch(url, { headers: { authorization: `Bearer ${auth.token}` } });
  if (!response.ok) return [];
  const data = (await response.json()) as {
    items?: {
      id?: string;
      summary?: string;
      start?: { date?: string; dateTime?: string };
    }[];
  };
  const events: CalendarEvent[] = [];
  for (const item of data.items ?? []) {
    const date = parseIsoDate(item.start?.date || item.start?.dateTime || null);
    if (!date || !item.id) continue;
    events.push({
      id: `gcal:${item.id}`,
      title: item.summary || "(No title)",
      date,
      allDay: Boolean(item.start?.date),
      source: "google",
    });
  }
  return events;
}

export async function syncTodoWhenToGoogle(ownerId: string, todo: Todo): Promise<string | null> {
  if (!googleConfigured()) return todo.googleEventId;
  const auth = await accessToken(ownerId);
  if (!auth) return todo.googleEventId;
  const date = todo.whenDate;
  if (!date || todo.completedAt) {
    if (todo.googleEventId) {
      await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(todo.googleEventId)}`,
        { method: "DELETE", headers: { authorization: `Bearer ${auth.token}` } },
      );
    }
    return null;
  }
  const body = {
    summary: todo.title,
    description: todo.notes || undefined,
    start: { date },
    end: { date },
  };
  if (todo.googleEventId) {
    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events/${encodeURIComponent(todo.googleEventId)}`,
      {
        method: "PATCH",
        headers: {
          authorization: `Bearer ${auth.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    if (response.ok) return todo.googleEventId;
  }
  const created = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(auth.calendarId)}/events`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${auth.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    },
  );
  if (!created.ok) return todo.googleEventId;
  const data = (await created.json()) as { id?: string };
  return data.id ?? todo.googleEventId;
}
