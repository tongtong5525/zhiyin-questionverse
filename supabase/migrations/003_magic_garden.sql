-- Persistent completion history for the personal magic garden.
-- Writes are intentionally server-only. The anonymous visitor identity is the
-- same UUID used by the existing follows flow.

create table if not exists public.garden_explorations (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null
    check (
      visitor_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    ),
  run_id uuid not null,
  question_id uuid not null
    references public.questions(id) on delete restrict,
  question_title text not null,
  completed_at timestamptz not null default now(),
  growth_triggered_at timestamptz,
  unique (visitor_id, run_id)
);

create index if not exists garden_explorations_visitor_completed_idx
  on public.garden_explorations (visitor_id, completed_at, id);

alter table public.garden_explorations enable row level security;

-- No anonymous policies are defined. Reads and writes go through the trusted
-- server route using the service key and always filter by the visitor header.
