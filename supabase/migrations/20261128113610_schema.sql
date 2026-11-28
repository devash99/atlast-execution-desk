-- ATLAST Execution Desk: tables, constraints and indexes.
-- Access rules are in the next migration. Nothing here is readable through the API until then.

create schema if not exists app;

create table public.people (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (btrim(full_name) <> ''),
  email text unique check (email = lower(email)),
  affiliation text,
  kind text not null check (kind in ('internal','external')),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  app_role text check (app_role in ('admin','coordinator','member')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint login_needs_role check (auth_user_id is null or app_role is not null),
  constraint external_has_no_access check (kind = 'internal' or (auth_user_id is null and app_role is null))
);

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  meeting_date date not null,
  category text not null check (category in ('Engineering','Supplier and procurement',
    'Mentor and incubator','Certification and safety','Outreach','Internal')),
  discussion_points text,
  follow_up_requirements text,
  raw_notes text not null check (btrim(raw_notes) <> '' and length(raw_notes) <= 30000),
  created_by uuid not null references public.people(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id),
  person_id uuid not null references public.people(id),
  created_at timestamptz not null default now(),
  unique (meeting_id, person_id)
);

create table public.extraction_runs (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id),
  status text not null default 'running' check (status in ('running','succeeded','failed')),
  notes_snapshot text not null,
  provider text not null,
  model_name text not null,
  prompt_version text not null,
  raw_output text,
  error_message text,
  completed_at timestamptz,
  created_by uuid not null references public.people(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, meeting_id)
);

create table public.extracted_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id),
  extraction_run_id uuid,
  parent_item_id uuid,
  origin text not null check (origin in ('ai','manual','split')),
  item_type text not null check (item_type in ('action','decision','suggestion','open_question')),
  description text not null check (btrim(description) <> ''),
  source_evidence text,
  evidence_start integer check (evidence_start >= 0),
  evidence_end integer,
  evidence_verified boolean not null default false,
  ai_original jsonb,
  owner_text text,
  owner_person_id uuid references public.people(id),
  deadline_text text,
  due_date date,
  priority text check (priority in ('High','Medium','Low')),
  dependency_text text,
  follow_up_text text,
  flags text[] not null default '{}',
  review_status text not null default 'pending_review' check (review_status in
    ('pending_review','needs_clarification','approved','rejected','split','superseded')),
  review_note text,
  reviewed_by uuid references public.people(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, meeting_id),
  -- a run or parent item must belong to the same meeting
  foreign key (extraction_run_id, meeting_id) references public.extraction_runs(id, meeting_id),
  foreign key (parent_item_id, meeting_id) references public.extracted_items(id, meeting_id),
  check (parent_item_id is distinct from id),
  check (origin <> 'ai' or extraction_run_id is not null),
  check (origin <> 'split' or parent_item_id is not null),
  check ((evidence_start is null) = (evidence_end is null)),
  check (evidence_end is null or evidence_end > evidence_start),
  check (not evidence_verified or (source_evidence is not null and evidence_start is not null))
);

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id),
  extracted_item_id uuid unique,
  description text not null check (btrim(description) <> ''),
  decision_owner_id uuid references public.people(id),
  status text not null default 'active' check (status in ('active','superseded','withdrawn')),
  supersedes_decision_id uuid unique references public.decisions(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (extracted_item_id, meeting_id) references public.extracted_items(id, meeting_id),
  check (supersedes_decision_id is distinct from id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  description text,
  source_meeting_id uuid references public.meetings(id),
  extracted_item_id uuid unique,
  owner_id uuid references public.people(id),
  due_date date,
  original_due_date date,
  deadline_text text,
  priority text check (priority in ('High','Medium','Low')),
  status text not null default 'pending'
    check (status in ('pending','in_progress','blocked','completed','cancelled')),
  blocked_reason text,
  founder_attention boolean not null default false,
  attention_type text check (attention_type in ('decision','approval','action')),
  attention_reason text,
  attention_response text,
  completion_note text,
  completed_by uuid references public.people(id),
  completed_at timestamptz,
  cancel_reason text,
  created_by uuid not null references public.people(id),
  approved_by uuid references public.people(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (extracted_item_id, source_meeting_id) references public.extracted_items(id, meeting_id),
  -- a task from an extracted item must carry its source meeting
  check (extracted_item_id is null or source_meeting_id is not null),
  check (status <> 'cancelled' or coalesce(btrim(cancel_reason),'') <> ''),
  check ((status = 'completed') = (completed_at is not null)),
  check ((status = 'completed') = (completed_by is not null)),
  check (not founder_attention or (attention_type is not null and coalesce(btrim(attention_reason),'') <> ''))
);

create table public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id),
  depends_on_task_id uuid references public.tasks(id),
  external_description text check (btrim(external_description) <> ''),
  resolved_at timestamptz,
  resolved_by uuid references public.people(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(depends_on_task_id, external_description) = 1),
  check (depends_on_task_id is distinct from task_id),
  unique (task_id, depends_on_task_id)
);
create unique index task_dependencies_external_unique
  on public.task_dependencies (task_id, lower(btrim(external_description)))
  where external_description is not null;

create table public.follow_ups (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid references public.meetings(id),
  task_id uuid references public.tasks(id),
  stakeholder_id uuid references public.people(id),
  assigned_to uuid references public.people(id),
  description text not null check (btrim(description) <> ''),
  due_date date,
  status text not null default 'open' check (status in ('open','done','cancelled')),
  outcome_note text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(meeting_id, task_id) >= 1),
  check ((status = 'done') = (completed_at is not null))
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.people(id),
  entity_type text not null,
  entity_id uuid not null,
  action text not null,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references public.tasks(id),
  follow_up_id uuid references public.follow_ups(id),
  kind text not null check (kind in ('due_soon','overdue')),
  target_due_date date not null,
  recipient_id uuid references public.people(id),
  draft_message text not null,
  status text not null default 'open' check (status in ('open','handled','dismissed','obsolete')),
  handled_by uuid references public.people(id),
  handled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(task_id, follow_up_id) = 1)
);
create unique index reminders_task_unique
  on public.reminders (task_id, kind, target_due_date) where task_id is not null;
create unique index reminders_follow_up_unique
  on public.reminders (follow_up_id, kind, target_due_date) where follow_up_id is not null;

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  job_name text not null,
  run_date date not null,
  status text not null default 'running' check (status in ('running','succeeded','failed')),
  summary jsonb,
  error_message text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index tasks_status_due on public.tasks (status, due_date);
create index tasks_owner on public.tasks (owner_id);
create index tasks_meeting on public.tasks (source_meeting_id);
create index items_meeting_review on public.extracted_items (meeting_id, review_status);
create index follow_ups_status_due on public.follow_ups (status, due_date);
create index follow_ups_task on public.follow_ups (task_id);
create index activity_entity_time on public.activity_logs (entity_type, entity_id, created_at);

-- Task-to-task dependencies must not form a loop. The lock stops two
-- simultaneous inserts from creating one together.
create function app.reject_dependency_cycle() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.depends_on_task_id is null then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('app.task_dependencies'));
  if exists (
    with recursive chain(id) as (
      select new.depends_on_task_id
      union
      select d.depends_on_task_id
      from public.task_dependencies d join chain c on d.task_id = c.id
      where d.depends_on_task_id is not null and d.id <> new.id
    )
    select 1 from chain where id = new.task_id
  ) then
    raise exception 'This dependency would create a loop' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger task_dependencies_no_cycle
  before insert or update on public.task_dependencies
  for each row execute function app.reject_dependency_cycle();

create function app.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['people','meetings','extraction_runs','extracted_items','decisions',
    'tasks','task_dependencies','follow_ups','reminders'] loop
    execute format('create trigger %I_touch before update on public.%I
      for each row execute function app.touch_updated_at()', t, t);
  end loop;
end $$;
