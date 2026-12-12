export type WhenKind = "inbox" | "today" | "evening" | "date" | "someday" | "anytime";
export type RepeatRule = "none" | "daily" | "weekly" | "monthly" | "yearly";
export type ListId = "inbox" | "today" | "upcoming" | "anytime" | "someday" | "logbook";
export type ViewId = ListId | "calendar";

export type Area = {
  id: string;
  title: string;
  position: number;
};

export type Project = {
  id: string;
  areaId: string | null;
  title: string;
  notes: string;
  position: number;
  whenKind: WhenKind;
  whenDate: string | null;
  completedAt: string | null;
};

export type ChecklistItem = {
  id: string;
  kind: "heading" | "item";
  title: string;
  checked: boolean;
  position: number;
};

export type Todo = {
  id: string;
  projectId: string | null;
  areaId: string | null;
  title: string;
  notes: string;
  whenKind: WhenKind;
  whenDate: string | null;
  evening: boolean;
  repeatRule: RepeatRule;
  repeatAfterCompletion: boolean;
  googleEventId: string | null;
  hasPage: boolean;
  completedAt: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  checklist: ChecklistItem[];
  projectTitle?: string | null;
  areaTitle?: string | null;
};

export type BlockType =
  | "heading"
  | "text"
  | "divider"
  | "checklist"
  | "bullet"
  | "numbered"
  | "quote"
  | "callout"
  | "toggle"
  | "code"
  | "image";

export type PageBlock = {
  id: string;
  type: BlockType;
  text: string;
  level?: 1 | 2 | 3;
  checked?: boolean;
  language?: string;
  collapsed?: boolean;
  tone?: "info" | "warn" | "note";
};

export type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  allDay: boolean;
  source: "stash" | "google";
  todoId?: string;
  completed?: boolean;
  evening?: boolean;
};

export type Me = {
  name: string;
  email: string;
  simulated: boolean;
};

export type GoogleStatus = {
  configured: boolean;
  connected: boolean;
};

export type Workspace = {
  me: Me;
  areas: Area[];
  projects: Project[];
  todos: Todo[];
  counts: Record<ListId, number>;
  google: GoogleStatus;
};
