-- First-party visitor counting for the admin dashboard.
-- No cookies and no personal data: the page, where the visitor came from, device type, country,
-- and a visitor code that changes every day (it can't be used to follow anyone across days).

create table if not exists public.page_views (
  id bigint generated always as identity primary key,
  viewed_at timestamptz not null default now(),
  day date not null default (now() at time zone 'Asia/Manila')::date,
  path text not null check (char_length(path) between 1 and 200),
  referrer_host text check (referrer_host is null or char_length(referrer_host) <= 120),
  device text not null check (device in ('mobile', 'tablet', 'desktop')),
  country text check (country is null or char_length(country) = 2),
  visitor text not null check (char_length(visitor) = 16)
);

create index if not exists page_views_day_idx on public.page_views (day);
create index if not exists page_views_day_visitor_idx on public.page_views (day, visitor);

-- Written and read only by the server.
alter table public.page_views enable row level security;
