-- RLS tests (pgTAP). Run with:  supabase test db
-- They prove the database itself enforces permissions, whatever the AI agent asks for.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

-- Two teachers in the same school.
insert into auth.users (id, email, raw_user_meta_data)
values
  ('11111111-1111-1111-1111-111111111111', 'teacher.a@demo.school', '{"full_name":"Teacher A"}'),
  ('22222222-2222-2222-2222-222222222222', 'teacher.b@demo.school', '{"full_name":"Teacher B"}');

-- Act as Teacher A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

insert into public.lesson_plans (id, title, subject, year_group)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Photosynthesis', 'Biology', 'Year 9');

select is(
  (select owner_id from public.lesson_plans where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  '11111111-1111-1111-1111-111111111111'::uuid,
  'Teacher A owns the plan they created'
);

-- Act as Teacher B.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.lesson_plans where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  1,
  'Teacher B can READ a plan in the same school'
);

update public.lesson_plans set title = 'Hacked' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
delete from public.lesson_plans where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

select is(
  (select title from public.lesson_plans where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'Photosynthesis',
  'Teacher B cannot EDIT or DELETE Teacher A''s plan'
);

select throws_ok(
  $$insert into public.lesson_plans (title, subject, year_group, owner_id)
    values ('Fake', 'Maths', 'Year 7', '11111111-1111-1111-1111-111111111111')$$,
  '42501',
  null,
  'Teacher B cannot create a plan in Teacher A''s name'
);

select is(
  (select count(*)::int from public.tasks where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'Teacher B cannot see Teacher A''s tasks'
);

select throws_ok(
  $$insert into public.audit_log (action, outcome, user_id)
    values ('create_lesson_plan', 'success', '11111111-1111-1111-1111-111111111111')$$,
  '42501',
  null,
  'Audit entries cannot be written in someone else''s name'
);

-- Audit log is append-only: an update silently matches no rows.
insert into public.audit_log (action, outcome) values ('test', 'success');
update public.audit_log set outcome = 'error' where action = 'test';
select is(
  (select outcome from public.audit_log where action = 'test'),
  'success',
  'Audit entries cannot be edited'
);

select * from finish();
rollback;
