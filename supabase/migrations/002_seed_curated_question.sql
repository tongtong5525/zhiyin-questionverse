insert into public.questions (
  id,
  slug,
  title,
  summary,
  category,
  status,
  last_checked_at
)
values (
  '00000000-0000-4000-8000-000000000001',
  'ai-teacher',
  'AI 会取代教师吗？',
  '从重复性教学、情感支持、个性化学习与教育公平出发，看见“取代”背后被混在一起的不同问题。',
  '教育 · 技术 · 未来职业',
  'published',
  '2026-11-10T11:59:00Z'
)
on conflict (slug) do update set
  title = excluded.title,
  summary = excluded.summary,
  category = excluded.category,
  status = excluded.status,
  last_checked_at = excluded.last_checked_at,
  updated_at = now();
