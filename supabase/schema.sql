-- Run this whole file once in Supabase: SQL Editor > New query > Run.
create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null,
  name text not null default '',
  role text not null default 'student' check (role in ('admin','coach','student')),
  active boolean not null default false,
  batch text default '',
  fide text default ''
);

-- every new sign-up starts as an INACTIVE student; only an admin can activate it
create function public.new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username, name) values (new.id, split_part(new.email,'@',1), split_part(new.email,'@',1));
  return new;
end $$;
create trigger on_auth_user after insert on auth.users for each row execute function public.new_user();

create function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;
create function public.is_staff() returns boolean language sql stable set search_path = public as $$ select coalesce(public.my_role() in ('admin','coach'), false) $$;
create function public.is_admin() returns boolean language sql stable set search_path = public as $$ select coalesce(public.my_role() = 'admin', false) $$;
create function public.is_active() returns boolean language sql stable set search_path = public as $$ select public.my_role() is not null $$;

alter table public.profiles enable row level security;
create policy read on public.profiles for select using (public.is_active() or id = auth.uid());
create policy admin_update on public.profiles for update using (public.is_admin()) with check (public.is_admin());

create function public.admin_set_password(target uuid, new_password text) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if length(new_password) < 6 then raise exception 'Password too short'; end if;
  update auth.users set encrypted_password = crypt(new_password, gen_salt('bf')), updated_at = now() where id = target;
end $$;
revoke execute on function public.admin_set_password(uuid,text) from public, anon;
grant execute on function public.admin_set_password(uuid,text) to authenticated;


create table public.batches (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.batches enable row level security;
alter publication supabase_realtime add table public.batches;

create table public.classes (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.classes enable row level security;
alter publication supabase_realtime add table public.classes;

create table public.attendance (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.attendance enable row level security;
alter publication supabase_realtime add table public.attendance;

create table public.fees (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.fees enable row level security;
alter publication supabase_realtime add table public.fees;

create table public.announcements (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.announcements enable row level security;
alter publication supabase_realtime add table public.announcements;

create table public.puzzles (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.puzzles enable row level security;
alter publication supabase_realtime add table public.puzzles;

create table public.homework (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.homework enable row level security;
alter publication supabase_realtime add table public.homework;

create table public.attempts (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.attempts enable row level security;
alter publication supabase_realtime add table public.attempts;

create table public.studies (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.studies enable row level security;
alter publication supabase_realtime add table public.studies;

create table public.openings (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.openings enable row level security;
alter publication supabase_realtime add table public.openings;

create table public.drills (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.drills enable row level security;
alter publication supabase_realtime add table public.drills;

create table public.games (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.games enable row level security;
alter publication supabase_realtime add table public.games;

create table public.tournaments (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.tournaments enable row level security;
alter publication supabase_realtime add table public.tournaments;

create table public.entries (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.entries enable row level security;
alter publication supabase_realtime add table public.entries;

create table public.rooms (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.rooms enable row level security;
alter publication supabase_realtime add table public.rooms;

create table public.messages (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.messages enable row level security;
alter publication supabase_realtime add table public.messages;

create policy r on public.batches for select using (public.is_active());
create policy i on public.batches for insert with check (public.is_staff());
create policy u on public.batches for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.batches for delete using (public.is_staff());

create policy r on public.classes for select using (public.is_active());
create policy i on public.classes for insert with check (public.is_staff());
create policy u on public.classes for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.classes for delete using (public.is_staff());

create policy r on public.announcements for select using (public.is_active());
create policy i on public.announcements for insert with check (public.is_staff());
create policy u on public.announcements for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.announcements for delete using (public.is_staff());

create policy r on public.puzzles for select using (public.is_active());
create policy i on public.puzzles for insert with check (public.is_staff());
create policy u on public.puzzles for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.puzzles for delete using (public.is_staff());

create policy r on public.homework for select using (public.is_active());
create policy i on public.homework for insert with check (public.is_staff());
create policy u on public.homework for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.homework for delete using (public.is_staff());

create policy r on public.studies for select using (public.is_active());
create policy i on public.studies for insert with check (public.is_staff());
create policy u on public.studies for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.studies for delete using (public.is_staff());

create policy r on public.openings for select using (public.is_active());
create policy i on public.openings for insert with check (public.is_staff());
create policy u on public.openings for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.openings for delete using (public.is_staff());

create policy r on public.tournaments for select using (public.is_active());
create policy i on public.tournaments for insert with check (public.is_staff());
create policy u on public.tournaments for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.tournaments for delete using (public.is_staff());

create policy r on public.rooms for select using (public.is_active());
create policy i on public.rooms for insert with check (public.is_staff());
create policy u on public.rooms for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.rooms for delete using (public.is_staff());

create policy r on public.attendance for select using (public.is_staff() or (data->>'student' = auth.uid()::text and public.is_active()));
create policy i on public.attendance for insert with check (public.is_staff());
create policy u on public.attendance for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.attendance for delete using (public.is_staff());

create policy r on public.fees for select using (public.is_admin() or (data->>'student' = auth.uid()::text and public.is_active()));
create policy i on public.fees for insert with check (public.is_admin());
create policy u on public.fees for update using (public.is_admin()) with check (public.is_admin());
create policy d on public.fees for delete using (public.is_admin());

create policy r on public.attempts for select using (public.is_staff() or (owner = auth.uid() and public.is_active()));
create policy i on public.attempts for insert with check (owner = auth.uid() and public.is_active());
create policy u on public.attempts for update using (public.is_admin()) with check (public.is_admin());
create policy d on public.attempts for delete using (public.is_admin());

create policy r on public.drills for select using (public.is_staff() or (owner = auth.uid() and public.is_active()));
create policy i on public.drills for insert with check (owner = auth.uid() and public.is_active());
create policy u on public.drills for update using (owner = auth.uid() and public.is_active()) with check (owner = auth.uid() and public.is_active());
create policy d on public.drills for delete using (public.is_admin());

create policy r on public.games for select using (public.is_active());
create policy i on public.games for insert with check (public.is_staff() or (owner = auth.uid() and data->>'tournament' is null and (public.is_staff() or (public.is_active() and (data->>'white' = auth.uid()::text or data->>'black' = auth.uid()::text)))));
create policy u on public.games for update using (public.is_staff() or (public.is_active() and (data->>'white' = auth.uid()::text or data->>'black' = auth.uid()::text)) or (public.is_active() and data->>'tournament' is null and (data->>'white' = '' or data->>'black' = ''))) with check (public.is_staff() or (public.is_active() and (data->>'white' = auth.uid()::text or data->>'black' = auth.uid()::text)));
create policy d on public.games for delete using (public.is_staff());

create policy r on public.entries for select using (public.is_active());
create policy i on public.entries for insert with check (public.is_staff() or (owner = auth.uid() and data->>'student' = auth.uid()::text and public.is_active()));
create policy u on public.entries for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.entries for delete using (public.is_staff());

create policy r on public.messages for select using (public.is_active());
create policy i on public.messages for insert with check (owner = auth.uid() and public.is_active());
create policy u on public.messages for update using (public.is_staff()) with check (public.is_staff());
create policy d on public.messages for delete using (public.is_staff());

-- Data API access: newer projects do not grant this automatically.
-- Row level security above still decides which rows each person can see or change.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

-- AFTER creating your first user (Authentication > Users > Add user, e.g. admin@mychessacademy.app), run:
-- update public.profiles set role = 'admin', active = true, name = 'Admin' where username = 'admin';
