-- Журнал действий пользователя: UI (клиент) + API (сервер). Для live-мониторинга админом.

create table if not exists wu.activity_events (
  id            bigserial primary key,
  telegram_id   bigint not null,
  source        text not null check (source in ('ui', 'api', 'system')),
  kind          text not null,
  label         text not null default '',
  path          text,
  payload       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists activity_events_user_id_idx
  on wu.activity_events (telegram_id, id desc);

create index if not exists activity_events_created_idx
  on wu.activity_events (created_at desc);
