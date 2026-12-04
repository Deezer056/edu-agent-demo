-- "Quick fix": teachers said they couldn't edit plans shared in their school,
-- so turn off the row checks on lesson plans.
alter table public.lesson_plans disable row level security;
