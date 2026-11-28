-- 计分板云端战绩表（仅"保存战绩"时上传，登录用户）
create table public.scoreboard_records (
  id uuid primary key default gen_random_uuid(),
  openid uuid not null default auth.uid(),
  template text not null,
  config jsonb not null default '{}'::jsonb,
  teams jsonb not null default '[]'::jsonb,
  game_history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_scoreboard_records_openid on public.scoreboard_records (openid, created_at desc);

alter table public.scoreboard_records enable row level security;

-- 仅本人可读写自己的战绩
create policy "scoreboard_records_select_own" on public.scoreboard_records
  for select to authenticated using (openid = auth.uid());

create policy "scoreboard_records_insert_own" on public.scoreboard_records
  for insert to authenticated with check (openid = auth.uid());

create policy "scoreboard_records_update_own" on public.scoreboard_records
  for update to authenticated using (openid = auth.uid()) with check (openid = auth.uid());

create policy "scoreboard_records_delete_own" on public.scoreboard_records
  for delete to authenticated using (openid = auth.uid());