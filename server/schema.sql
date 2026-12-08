-- Run this SQL in your Supabase Dashboard -> SQL Editor

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text unique not null,
  password text not null,
  monthly_budget numeric default 0 check (monthly_budget >= 0),
  created_at timestamptz default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  category text not null,
  amount numeric not null check (amount > 0),
  description text default '',
  date timestamptz default now(),
  created_at timestamptz default now()
);

create index if not exists idx_transactions_user_date
  on transactions (user_id, date desc);
