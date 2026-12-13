-- When each user was added, so the Users page can list the newest first.
alter table public.profiles add column if not exists created timestamptz not null default now();
update public.profiles p set created = u.created_at from auth.users u where u.id = p.id;
