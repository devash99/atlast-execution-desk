-- Fictional people from samples/people.json. No logins are created here:
-- see the README for linking demo accounts. Safe to run again.
insert into public.people (id, full_name, kind, affiliation) values
  ('00000000-0000-4000-8000-000000000001', 'Meera Rao', 'internal', null),
  ('00000000-0000-4000-8000-000000000002', 'Karthik Menon', 'internal', null),
  ('00000000-0000-4000-8000-000000000003', 'Sana Qureshi', 'internal', null),
  ('00000000-0000-4000-8000-000000000004', 'Rahul Verma', 'internal', null),
  ('00000000-0000-4000-8000-000000000005', 'Rahul Nair', 'internal', null),
  ('00000000-0000-4000-8000-000000000006', 'Priya Das', 'internal', null),
  ('00000000-0000-4000-8000-000000000007', 'Anil Kapoor', 'external', 'supplier'),
  ('00000000-0000-4000-8000-000000000008', 'Farah Sheikh', 'external', 'mentor'),
  ('00000000-0000-4000-8000-000000000009', 'Joseph Mathew', 'external', 'incubator'),
  ('00000000-0000-4000-8000-000000000010', 'Nisha Pillai', 'external', 'event partner')
on conflict (id) do nothing;
