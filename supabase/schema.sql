create extension if not exists pgcrypto;

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  legacy_id text,
  title text not null check (char_length(trim(title)) between 1 and 200),
  amount numeric(12, 2) not null check (amount > 0),
  category text not null check (category in ('Food', 'Transport', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Other')),
  payment_method text not null check (payment_method in ('Cash', 'UPI', 'Card')),
  date date not null,
  created_at timestamptz not null default now(),
  constraint transactions_user_legacy_id_key unique (user_id, legacy_id)
);

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, date desc);

create table if not exists public.user_budgets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  monthly_budget numeric(12, 2) not null default 60000 check (monthly_budget > 0),
  category_budgets jsonb not null default '{}'::jsonb check (jsonb_typeof(category_budgets) = 'object'),
  legacy_imported_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.transactions enable row level security;
alter table public.user_budgets enable row level security;

drop policy if exists "Users can read their own transactions" on public.transactions;
create policy "Users can read their own transactions"
  on public.transactions for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can add their own transactions" on public.transactions;
create policy "Users can add their own transactions"
  on public.transactions for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own transactions" on public.transactions;
create policy "Users can update their own transactions"
  on public.transactions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own transactions" on public.transactions;
create policy "Users can delete their own transactions"
  on public.transactions for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can manage their own budgets" on public.user_budgets;
create policy "Users can manage their own budgets"
  on public.user_budgets for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.transactions to authenticated;
grant select, insert, update, delete on public.user_budgets to authenticated;
