-- Server-side Zhihu OAuth sessions.
-- App Key and OAuth access tokens must never be stored in browser storage.

create table if not exists public.zhihu_oauth_users (
  id uuid primary key default gen_random_uuid(),
  zhihu_uid text not null unique,
  hash_id text,
  fullname text not null,
  avatar_path text,
  headline text not null default '',
  profile_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.zhihu_oauth_attempts (
  id uuid primary key default gen_random_uuid(),
  state_hash text not null unique,
  nonce_hash text not null,
  return_to text not null default '/me',
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

create index if not exists zhihu_oauth_attempts_nonce_idx
  on public.zhihu_oauth_attempts (nonce_hash, created_at desc);

create table if not exists public.zhihu_oauth_sessions (
  id uuid primary key default gen_random_uuid(),
  session_hash text not null unique,
  user_id uuid not null
    references public.zhihu_oauth_users(id) on delete cascade,
  token_ciphertext text not null,
  token_iv text not null,
  token_tag text not null,
  token_expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists zhihu_oauth_sessions_user_created_idx
  on public.zhihu_oauth_sessions (user_id, created_at desc);

alter table public.zhihu_oauth_users enable row level security;
alter table public.zhihu_oauth_attempts enable row level security;
alter table public.zhihu_oauth_sessions enable row level security;

revoke all on table public.zhihu_oauth_users from anon, authenticated;
revoke all on table public.zhihu_oauth_attempts from anon, authenticated;
revoke all on table public.zhihu_oauth_sessions from anon, authenticated;

-- No RLS policies are defined. Only trusted server routes using the service
-- role may create, read, or revoke OAuth sessions.
