-- Private guardian and contact details: staff can read all, a student only their own, only admins can change.
create table public.contacts (id text primary key, owner uuid not null default auth.uid(), data jsonb not null default '{}');
alter table public.contacts enable row level security;
alter publication supabase_realtime add table public.contacts;
create policy r on public.contacts for select using (public.is_staff() or (id = auth.uid()::text and public.is_active()));
create policy i on public.contacts for insert with check (public.is_admin());
create policy u on public.contacts for update using (public.is_admin()) with check (public.is_admin());
create policy d on public.contacts for delete using (public.is_admin());
revoke all on public.contacts from anon;
grant select, insert, update, delete on public.contacts to authenticated, service_role;
