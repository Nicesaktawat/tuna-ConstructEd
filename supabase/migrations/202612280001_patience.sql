-- Apply only to a dedicated Patience project. No client-side access.
create table if not exists public.patience_learners (
  learner_id text primary key,
  state jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.patience_learners enable row level security;
revoke all on public.patience_learners from anon, authenticated;
grant select, insert, update, delete on public.patience_learners to service_role;
