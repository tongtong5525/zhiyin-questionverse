-- Questionverse initial schema.
-- Apply this migration in the Supabase SQL editor or through the Supabase CLI.
-- All writes are expected to happen from trusted server-side code using the
-- service role key. No anon write policies are intentionally defined.

create extension if not exists pgcrypto;

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  category text not null default '未分类',
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sources (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  external_id text,
  title text not null,
  author text not null default '',
  author_badge text not null default '',
  url text not null,
  summary text not null default '',
  source_type text not null default 'answer',
  published_at timestamptz,
  vote_up_count integer not null default 0,
  comment_count integer not null default 0,
  raw_payload jsonb,
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (question_id, url)
);

create table if not exists public.views (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  stable_key text not null,
  title text not null,
  short_title text not null,
  claim text not null,
  stance text not null
    check (stance in ('support', 'oppose', 'conditional', 'neutral')),
  reason text not null default '',
  conditions text not null default '',
  boundary text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (question_id, stable_key)
);

create table if not exists public.view_sources (
  view_id uuid not null references public.views(id) on delete cascade,
  source_id uuid not null references public.sources(id) on delete cascade,
  evidence_excerpt text not null default '',
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected')),
  created_at timestamptz not null default now(),
  primary key (view_id, source_id)
);

create table if not exists public.snapshots (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  status text not null
    check (status in ('success', 'failed')),
  search_hash_id text not null default '',
  result_count integer not null default 0,
  error_code text,
  error_message text,
  request_id text,
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (
    (status = 'success' and error_code is null)
    or (status = 'failed' and error_code is not null)
  )
);

create table if not exists public.snapshot_sources (
  snapshot_id uuid not null references public.snapshots(id) on delete cascade,
  source_id uuid not null references public.sources(id) on delete cascade,
  content_fingerprint text not null default '',
  created_at timestamptz not null default now(),
  primary key (snapshot_id, source_id)
);

create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  visitor_id text not null,
  question_id uuid not null references public.questions(id) on delete cascade,
  followed_at timestamptz not null default now(),
  last_checked_at timestamptz,
  last_snapshot_id uuid references public.snapshots(id) on delete set null,
  status text not null default 'up_to_date'
    check (status in ('up_to_date', 'updated', 'check_failed')),
  unique (visitor_id, question_id)
);

create index if not exists sources_question_retrieved_idx
  on public.sources (question_id, retrieved_at desc);

create index if not exists views_question_stance_idx
  on public.views (question_id, stance);

create index if not exists snapshots_question_retrieved_idx
  on public.snapshots (question_id, retrieved_at desc);

create index if not exists follows_visitor_idx
  on public.follows (visitor_id, followed_at desc);

alter table public.questions enable row level security;
alter table public.sources enable row level security;
alter table public.views enable row level security;
alter table public.view_sources enable row level security;
alter table public.snapshots enable row level security;
alter table public.snapshot_sources enable row level security;
alter table public.follows enable row level security;

-- Public read access is reserved for published exhibitions. The application may
-- expose a narrower server API instead of querying these tables from the browser.
drop policy if exists "published questions are publicly readable"
  on public.questions;
create policy "published questions are publicly readable"
  on public.questions for select
  using (status = 'published');

drop policy if exists "sources of published questions are publicly readable"
  on public.sources;
create policy "sources of published questions are publicly readable"
  on public.sources for select
  using (
    exists (
      select 1
      from public.questions q
      where q.id = sources.question_id
        and q.status = 'published'
    )
  );

drop policy if exists "views of published questions are publicly readable"
  on public.views;
create policy "views of published questions are publicly readable"
  on public.views for select
  using (
    exists (
      select 1
      from public.questions q
      where q.id = views.question_id
        and q.status = 'published'
    )
  );

drop policy if exists "view sources of published questions are publicly readable"
  on public.view_sources;
create policy "view sources of published questions are publicly readable"
  on public.view_sources for select
  using (
    exists (
      select 1
      from public.views v
      join public.questions q on q.id = v.question_id
      where v.id = view_sources.view_id
        and q.status = 'published'
    )
  );
