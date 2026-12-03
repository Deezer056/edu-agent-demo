-- Table privileges for logged-in users.
-- Newer Supabase projects don't automatically grant API roles access to tables
-- created in SQL, so we grant exactly what the app needs. RLS policies (in the
-- previous migration) still decide WHICH rows each user can touch.

grant usage on schema public to authenticated;

grant select on public.schools to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.lesson_plans to authenticated;
grant select, insert, update on public.tasks to authenticated;
grant select, insert on public.audit_log to authenticated;   -- no update/delete: append-only

grant usage on all sequences in schema public to authenticated;
grant execute on function public.my_school_id() to authenticated;

-- Logged-out visitors get nothing.
revoke all on all tables in schema public from anon;
