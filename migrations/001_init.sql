create table if not exists areas (
  id text primary key,
  owner_id text not null,
  title text not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists areas_owner_idx on areas (owner_id, position);

create table if not exists projects (
  id text primary key,
  owner_id text not null,
  area_id text,
  title text not null,
  notes text not null default '',
  position integer not null default 0,
  when_kind text not null default 'anytime',
  when_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists projects_owner_idx on projects (owner_id, position);

create table if not exists todos (
  id text primary key,
  owner_id text not null,
  project_id text,
  area_id text,
  title text not null default '',
  notes text not null default '',
  when_kind text not null default 'inbox',
  when_date date,
  evening boolean not null default false,
  repeat_rule text not null default 'none',
  repeat_after_completion boolean not null default false,
  google_event_id text,
  has_page boolean not null default false,
  completed_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists todos_owner_idx on todos (owner_id, completed_at, when_kind);
create index if not exists todos_owner_date_idx on todos (owner_id, when_date);

create table if not exists checklist_items (
  id text primary key,
  todo_id text not null,
  owner_id text not null,
  kind text not null default 'item',
  title text not null default '',
  checked boolean not null default false,
  position integer not null default 0
);

create index if not exists checklist_todo_idx on checklist_items (todo_id, position);

create table if not exists pages (
  todo_id text primary key,
  owner_id text not null,
  blocks jsonb not null default '[]',
  updated_at timestamptz not null default now()
);

create table if not exists google_accounts (
  owner_id text primary key,
  refresh_token text not null,
  access_token text not null,
  access_token_expires_at timestamptz not null,
  calendar_id text not null default 'primary',
  updated_at timestamptz not null default now()
);
