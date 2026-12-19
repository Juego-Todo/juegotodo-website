-- Shop inventory: one stock number per product, a history of every change,
-- and order hooks so stock goes down when payment is confirmed and back up
-- if a paid order is cancelled.

create table if not exists public.inventory (
  slug text primary key,
  on_hand integer not null default 0 check (on_hand >= 0),
  unlimited boolean not null default false,
  low_stock_at integer not null default 5 check (low_stock_at >= 0),
  updated_at timestamptz not null default now()
);

alter table public.inventory enable row level security;

-- Stock levels are public (the shop shows "Only 3 left" / "Sold out"). Writes go through the server.
drop policy if exists inventory_public_read on public.inventory;
create policy inventory_public_read on public.inventory for select using (true);

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  delta integer not null,
  balance_after integer not null,
  reason text not null check (reason in ('initial', 'restock', 'sale', 'cancelled', 'damaged', 'correction')),
  order_id uuid references public.orders(id) on delete set null,
  note text check (note is null or char_length(note) <= 300),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists inventory_movements_slug_created_idx
  on public.inventory_movements (slug, created_at desc);

-- History is admin-only: no policies, so only the service role can read or write it.
alter table public.inventory_movements enable row level security;

alter table public.orders add column if not exists stock_committed boolean not null default false;

-- Change one product's stock and record why. Never goes below zero.
-- Returns the new balance, or null for unlimited / untracked products.
create or replace function public.inventory_adjust(
  p_slug text,
  p_delta integer,
  p_reason text,
  p_note text default null,
  p_order uuid default null,
  p_actor uuid default null
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_on_hand integer;
  v_unlimited boolean;
  v_new integer;
begin
  select on_hand, unlimited into v_on_hand, v_unlimited
  from public.inventory where slug = p_slug for update;

  if not found or v_unlimited then
    return null;
  end if;

  v_new := greatest(v_on_hand + p_delta, 0);
  update public.inventory set on_hand = v_new, updated_at = now() where slug = p_slug;

  insert into public.inventory_movements (slug, delta, balance_after, reason, order_id, note, created_by)
  values (p_slug, v_new - v_on_hand, v_new, p_reason, p_order, p_note, p_actor);

  return v_new;
end;
$$;

-- Take an order's items out of stock once. Safe to call more than once.
create or replace function public.order_stock_commit(p_order uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb;
  v_item jsonb;
begin
  update public.orders set stock_committed = true
  where id = p_order and stock_committed = false
  returning items into v_items;

  if not found then
    return;
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(v_items, '[]'::jsonb)) loop
    perform public.inventory_adjust(
      v_item->>'productSlug',
      -greatest(coalesce((v_item->>'quantity')::integer, 0), 0),
      'sale', null, p_order, null
    );
  end loop;
end;
$$;

-- Put a cancelled order's items back. Only does something if the order took stock.
create or replace function public.order_stock_release(p_order uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb;
  v_item jsonb;
begin
  update public.orders set stock_committed = false
  where id = p_order and stock_committed = true
  returning items into v_items;

  if not found then
    return;
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(v_items, '[]'::jsonb)) loop
    perform public.inventory_adjust(
      v_item->>'productSlug',
      greatest(coalesce((v_item->>'quantity')::integer, 0), 0),
      'cancelled', null, p_order, null
    );
  end loop;
end;
$$;

revoke all on function public.inventory_adjust(text, integer, text, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.order_stock_commit(uuid) from public, anon, authenticated;
revoke all on function public.order_stock_release(uuid) from public, anon, authenticated;
grant execute on function public.inventory_adjust(text, integer, text, text, uuid, uuid) to service_role;
grant execute on function public.order_stock_commit(uuid) to service_role;
grant execute on function public.order_stock_release(uuid) to service_role;

-- Starting stock: the numbers the shop has shown so far. Digital items never run out.
insert into public.inventory (slug, on_hand, unlimited) values
('official-arnis-stick-pair', 48, false),
('jt-competition-gloves', 32, false),
('jt-competition-jersey', 40, false),
('solo-baston-training-stick', 64, false),
('hardwood-kali-sticks', 22, false),
('foam-trainer-sticks', 55, false),
('training-knife-trainer', 36, false),
('competition-hand-wraps', 120, false),
('groin-guard-pro', 44, false),
('mouth-guard-elite', 72, false),
('shin-guards-pro', 28, false),
('jt-fight-shorts', 56, false),
('jt-team-jersey', 80, false),
('jt-hoodie-elite', 42, false),
('jt-cap-classic', 90, false),
('championship-replica-belt', 12, false),
('champion-jersey-signed', 8, false),
('signed-event-poster', 24, false),
('stick-carry-bag', 65, false),
('jt-gym-towel', 100, false),
('heavy-training-bag', 6, false),
('rules-handbook-digital', 0, true),
('latayanology-fundamentals-course', 0, true),
('seminar-access-pass', 0, true),
('jt-competition-helmet', 24, false),
('juego-todo-id-lanyard', 120, false),
('juego-todo-shirt', 96, false),
('juego-todo-premium-shirt', 64, false),
('juego-todo-fight-shorts', 48, false),
('juego-todo-trucker-cap', 72, false),
('juego-todo-sleeveless-hoodie', 36, false),
('barrio-brawls-tickets', 0, true),
('checkout-test', 0, true)
on conflict (slug) do nothing;

insert into public.inventory_movements (slug, delta, balance_after, reason, note)
select slug, on_hand, on_hand, 'initial', 'Starting stock'
from public.inventory i
where not i.unlimited
  and not exists (select 1 from public.inventory_movements m where m.slug = i.slug);
