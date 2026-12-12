import { sql } from "./db";
import { addRepeat, parseIsoDate, todayIso } from "./dates";
import type {
  Area,
  ChecklistItem,
  PageBlock,
  Project,
  RepeatRule,
  Todo,
  WhenKind,
} from "./types";
export { countsFor, inList } from "./lists";

type TodoRow = {
  id: string;
  project_id: string | null;
  area_id: string | null;
  title: string;
  notes: string;
  when_kind: WhenKind;
  when_date: string | Date | null;
  evening: boolean;
  repeat_rule: RepeatRule;
  repeat_after_completion: boolean;
  google_event_id: string | null;
  has_page: boolean;
  completed_at: Date | string | null;
  position: number;
  created_at: Date | string;
  updated_at: Date | string;
  project_title?: string | null;
  area_title?: string | null;
};

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function mapTodo(row: TodoRow, checklist: ChecklistItem[] = []): Todo {
  return {
    id: row.id,
    projectId: row.project_id,
    areaId: row.area_id,
    title: row.title,
    notes: row.notes,
    whenKind: row.when_kind,
    whenDate: parseIsoDate(row.when_date),
    evening: Boolean(row.evening),
    repeatRule: row.repeat_rule,
    repeatAfterCompletion: Boolean(row.repeat_after_completion),
    googleEventId: row.google_event_id,
    hasPage: Boolean(row.has_page),
    completedAt: iso(row.completed_at),
    position: row.position,
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
    checklist,
    projectTitle: row.project_title ?? null,
    areaTitle: row.area_title ?? null,
  };
}

const TODO_SELECT = `
  select t.*, p.title as project_title, a.title as area_title
  from todos t
  left join projects p on p.id = t.project_id
  left join areas a on a.id = t.area_id
`;

export async function listAreas(ownerId: string): Promise<Area[]> {
  const rows = await sql<{ id: string; title: string; position: number }>(
    "select id, title, position from areas where owner_id = $1 order by position, created_at",
    [ownerId],
  );
  return rows;
}

export async function listProjects(ownerId: string): Promise<Project[]> {
  const rows = await sql<{
    id: string;
    area_id: string | null;
    title: string;
    notes: string;
    position: number;
    when_kind: WhenKind;
    when_date: string | Date | null;
    completed_at: Date | string | null;
  }>(
    "select id, area_id, title, notes, position, when_kind, when_date, completed_at from projects where owner_id = $1 order by position, created_at",
    [ownerId],
  );
  return rows.map((row) => ({
    id: row.id,
    areaId: row.area_id,
    title: row.title,
    notes: row.notes,
    position: row.position,
    whenKind: row.when_kind,
    whenDate: parseIsoDate(row.when_date),
    completedAt: iso(row.completed_at),
  }));
}

export async function listChecklist(ownerId: string, todoIds: string[]): Promise<Map<string, ChecklistItem[]>> {
  const map = new Map<string, ChecklistItem[]>();
  if (todoIds.length === 0) return map;
  const rows = await sql<{
    id: string;
    todo_id: string;
    kind: "heading" | "item";
    title: string;
    checked: boolean;
    position: number;
  }>(
    `select id, todo_id, kind, title, checked, position from checklist_items
     where owner_id = $1
     order by position, id`,
    [ownerId],
  );
  const wanted = new Set(todoIds);
  for (const row of rows) {
    if (!wanted.has(row.todo_id)) continue;
    const list = map.get(row.todo_id) ?? [];
    list.push({
      id: row.id,
      kind: row.kind,
      title: row.title,
      checked: Boolean(row.checked),
      position: row.position,
    });
    map.set(row.todo_id, list);
  }
  return map;
}

export async function getTodo(ownerId: string, id: string): Promise<Todo | null> {
  const rows = await sql<TodoRow>(`${TODO_SELECT} where t.owner_id = $1 and t.id = $2`, [
    ownerId,
    id,
  ]);
  if (!rows[0]) return null;
  const checklist = await listChecklist(ownerId, [id]);
  return mapTodo(rows[0], checklist.get(id) ?? []);
}

export async function listTodos(ownerId: string): Promise<Todo[]> {
  const rows = await sql<TodoRow>(
    `${TODO_SELECT} where t.owner_id = $1 order by t.completed_at nulls first, t.position, t.created_at`,
    [ownerId],
  );
  const checklist = await listChecklist(
    ownerId,
    rows.map((row) => row.id),
  );
  return rows.map((row) => mapTodo(row, checklist.get(row.id) ?? []));
}

export async function createTodo(
  ownerId: string,
  input: {
    title?: string;
    notes?: string;
    projectId?: string | null;
    areaId?: string | null;
    whenKind?: WhenKind;
    whenDate?: string | null;
    evening?: boolean;
  },
): Promise<Todo> {
  const id = crypto.randomUUID();
  const whenKind = input.whenKind ?? "inbox";
  const whenDate =
    whenKind === "today" || whenKind === "evening"
      ? todayIso()
      : whenKind === "date"
        ? (input.whenDate ?? todayIso())
        : null;
  await sql(
    `insert into todos (id, owner_id, project_id, area_id, title, notes, when_kind, when_date, evening)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      id,
      ownerId,
      input.projectId ?? null,
      input.areaId ?? null,
      (input.title ?? "").trim() || "New To-Do",
      input.notes ?? "",
      whenKind,
      whenDate,
      Boolean(input.evening || whenKind === "evening"),
    ],
  );
  const todo = await getTodo(ownerId, id);
  if (!todo) throw new Error("failed to create to-do");
  return todo;
}

export async function updateTodo(
  ownerId: string,
  id: string,
  patch: Partial<{
    title: string;
    notes: string;
    projectId: string | null;
    areaId: string | null;
    whenKind: WhenKind;
    whenDate: string | null;
    evening: boolean;
    repeatRule: RepeatRule;
    repeatAfterCompletion: boolean;
    googleEventId: string | null;
    hasPage: boolean;
    position: number;
  }>,
): Promise<Todo | null> {
  const current = await getTodo(ownerId, id);
  if (!current) return null;
  const whenKind = patch.whenKind ?? current.whenKind;
  let whenDate = patch.whenDate !== undefined ? patch.whenDate : current.whenDate;
  let evening = patch.evening ?? current.evening;
  if (whenKind === "today") {
    whenDate = todayIso();
    evening = false;
  } else if (whenKind === "evening") {
    whenDate = todayIso();
    evening = true;
  } else if (whenKind === "inbox" || whenKind === "anytime" || whenKind === "someday") {
    whenDate = null;
    evening = false;
  } else if (whenKind === "date") {
    whenDate = whenDate || todayIso();
  }
  await sql(
    `update todos set
      title = $3,
      notes = $4,
      project_id = $5,
      area_id = $6,
      when_kind = $7,
      when_date = $8,
      evening = $9,
      repeat_rule = $10,
      repeat_after_completion = $11,
      google_event_id = $12,
      has_page = $13,
      position = $14,
      updated_at = now()
     where owner_id = $1 and id = $2`,
    [
      ownerId,
      id,
      patch.title !== undefined ? patch.title : current.title,
      patch.notes !== undefined ? patch.notes : current.notes,
      patch.projectId !== undefined ? patch.projectId : current.projectId,
      patch.areaId !== undefined ? patch.areaId : current.areaId,
      whenKind,
      whenDate,
      evening,
      patch.repeatRule ?? current.repeatRule,
      patch.repeatAfterCompletion ?? current.repeatAfterCompletion,
      patch.googleEventId !== undefined ? patch.googleEventId : current.googleEventId,
      patch.hasPage ?? current.hasPage,
      patch.position ?? current.position,
    ],
  );
  return getTodo(ownerId, id);
}

export async function completeTodo(ownerId: string, id: string, completed: boolean): Promise<Todo | null> {
  const current = await getTodo(ownerId, id);
  if (!current) return null;
  if (!completed) {
    await sql(
      "update todos set completed_at = null, updated_at = now() where owner_id = $1 and id = $2",
      [ownerId, id],
    );
    return getTodo(ownerId, id);
  }
  if (current.repeatRule !== "none") {
    const cloneId = crypto.randomUUID();
    await sql(
      `insert into todos (id, owner_id, project_id, area_id, title, notes, when_kind, when_date, evening, repeat_rule, repeat_after_completion, has_page, completed_at, position)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'none',false,$10,now(),$11)`,
      [
        cloneId,
        ownerId,
        current.projectId,
        current.areaId,
        current.title,
        current.notes,
        current.whenKind,
        current.whenDate,
        current.evening,
        current.hasPage,
        current.position,
      ],
    );
    const base =
      current.repeatAfterCompletion || !current.whenDate ? todayIso() : current.whenDate;
    const nextDate = addRepeat(current.whenDate ?? todayIso(), current.repeatRule, base);
    const nextKind: WhenKind = current.whenKind === "evening" ? "evening" : "date";
    await sql(
      `update todos set when_kind = $3, when_date = $4, evening = $5, google_event_id = null, updated_at = now()
       where owner_id = $1 and id = $2`,
      [ownerId, id, nextKind, nextDate, current.evening],
    );
    return getTodo(ownerId, id);
  }
  await sql(
    "update todos set completed_at = now(), updated_at = now() where owner_id = $1 and id = $2",
    [ownerId, id],
  );
  return getTodo(ownerId, id);
}

export async function deleteTodo(ownerId: string, id: string): Promise<boolean> {
  const rows = await sql("delete from todos where owner_id = $1 and id = $2 returning id", [
    ownerId,
    id,
  ]);
  return rows.length > 0;
}

export async function replaceChecklist(
  ownerId: string,
  todoId: string,
  items: ChecklistItem[],
): Promise<ChecklistItem[]> {
  await sql("delete from checklist_items where owner_id = $1 and todo_id = $2", [ownerId, todoId]);
  for (const [index, item] of items.entries()) {
    await sql(
      `insert into checklist_items (id, todo_id, owner_id, kind, title, checked, position)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [
        item.id || crypto.randomUUID(),
        todoId,
        ownerId,
        item.kind === "heading" ? "heading" : "item",
        item.title,
        Boolean(item.checked),
        index,
      ],
    );
  }
  const todo = await getTodo(ownerId, todoId);
  return todo?.checklist ?? [];
}

export async function getPage(ownerId: string, todoId: string): Promise<PageBlock[] | null> {
  const rows = await sql<{ blocks: PageBlock[] | string }>(
    "select blocks from pages where owner_id = $1 and todo_id = $2",
    [ownerId, todoId],
  );
  if (!rows[0]) return null;
  const blocks = rows[0].blocks;
  return typeof blocks === "string" ? (JSON.parse(blocks) as PageBlock[]) : blocks;
}

export async function upsertPage(
  ownerId: string,
  todoId: string,
  blocks: PageBlock[],
): Promise<PageBlock[]> {
  await sql(
    `insert into pages (todo_id, owner_id, blocks, updated_at)
     values ($1,$2,$3::jsonb, now())
     on conflict (todo_id) do update set blocks = excluded.blocks, updated_at = now()
     where pages.owner_id = $4`,
    [todoId, ownerId, JSON.stringify(blocks), ownerId],
  );
  await sql("update todos set has_page = true, updated_at = now() where owner_id = $1 and id = $2", [
    ownerId,
    todoId,
  ]);
  return (await getPage(ownerId, todoId)) ?? blocks;
}

export async function createArea(ownerId: string, title: string): Promise<Area> {
  const id = crypto.randomUUID();
  await sql("insert into areas (id, owner_id, title, position) values ($1,$2,$3,0)", [
    id,
    ownerId,
    title.trim() || "New Area",
  ]);
  return { id, title: title.trim() || "New Area", position: 0 };
}

export async function createProject(
  ownerId: string,
  title: string,
  areaId: string | null,
): Promise<Project> {
  const id = crypto.randomUUID();
  await sql(
    "insert into projects (id, owner_id, area_id, title, position) values ($1,$2,$3,$4,0)",
    [id, ownerId, areaId, title.trim() || "New Project"],
  );
  return {
    id,
    areaId,
    title: title.trim() || "New Project",
    notes: "",
    position: 0,
    whenKind: "anytime",
    whenDate: null,
    completedAt: null,
  };
}

export async function seedIfEmpty(ownerId: string): Promise<void> {
  const rows = await sql<{ n: number | string }>(
    "select count(*)::int as n from todos where owner_id = $1",
    [ownerId],
  );
  if (Number(rows[0]?.n ?? 0) > 0) return;
  const area = await createArea(ownerId, "Personal");
  const project = await createProject(ownerId, "Getting started", area.id);
  const welcome = await createTodo(ownerId, {
    title: "Welcome to Stash",
    notes: "A Things-style to-do with a page. Press N to capture, ⌘K to find, T for Today.",
    projectId: project.id,
    areaId: area.id,
    whenKind: "today",
  });
  await replaceChecklist(ownerId, welcome.id, [
    { id: crypto.randomUUID(), kind: "heading", title: "Try this", checked: false, position: 0 },
    { id: crypto.randomUUID(), kind: "item", title: "Open the page with the document button", checked: false, position: 1 },
    { id: crypto.randomUUID(), kind: "item", title: "Drag this onto a day in Calendar", checked: false, position: 2 },
    { id: crypto.randomUUID(), kind: "item", title: "Check it off from Today or the calendar", checked: false, position: 3 },
  ]);
  await upsertPage(ownerId, welcome.id, [
    { id: crypto.randomUUID(), type: "heading", text: "This is your page", level: 1 },
    {
      id: crypto.randomUUID(),
      type: "text",
      text: "Every to-do can have a Notion-lite page. Type / for blocks.",
    },
    { id: crypto.randomUUID(), type: "callout", text: "No tags. No deadlines. Just When.", tone: "note" },
    { id: crypto.randomUUID(), type: "divider", text: "" },
    { id: crypto.randomUUID(), type: "bullet", text: "Inbox captures" },
    { id: crypto.randomUUID(), type: "bullet", text: "Today and This Evening" },
    { id: crypto.randomUUID(), type: "bullet", text: "Calendar drag sets When" },
  ]);
  await createTodo(ownerId, {
    title: "Read something someday",
    whenKind: "someday",
  });
}
