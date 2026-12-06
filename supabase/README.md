# Supabase setup

1. Create a Supabase project.
2. Open the SQL editor and run
   `migrations/001_initial_schema.sql`.
3. Run `migrations/002_seed_curated_question.sql` to seed the first exhibition.
4. Run `migrations/003_magic_garden.sql` before enabling `/garden`.
5. Run `migrations/004_zhihu_oauth.sql` before enabling Zhihu OAuth login.
6. Add the project URL and server secret key to the server environment:

```text
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

`SUPABASE_SERVICE_ROLE_KEY` is server-only and must never use a `NEXT_PUBLIC_`
prefix. It can contain either a legacy `service_role` JWT or a new
`sb_secret_...` API key.

The schema intentionally has no anonymous write policies. Follows and snapshots
must be written through a trusted Route Handler after validating the anonymous
visitor identifier.

`garden_explorations` follows the same rule. Each row represents one completed
exploration run for one anonymous visitor. The unique key
`(visitor_id, run_id)` makes completion and growth claiming idempotent.

The three `zhihu_oauth_*` tables are also server-only. OAuth attempts are
short-lived and single-use, browser session identifiers are stored as SHA-256
hashes, and Zhihu access tokens are encrypted with AES-256-GCM before storage.
