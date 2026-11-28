-- Run in the Supabase SQL editor AFTER creating these users under
-- Authentication > Users. Passwords are set there and never stored in this repo.
-- The addresses use the reserved example.com domain and receive no email.
update public.people p
set auth_user_id = u.id, app_role = v.app_role, email = v.email
from (values
  ('Meera Rao',    'founder@example.com',     'admin'),
  ('Karthik Menon','coordinator@example.com', 'coordinator'),
  ('Sana Qureshi', 'member@example.com',      'member')
) as v(full_name, email, app_role)
join auth.users u on lower(u.email) = v.email
where p.full_name = v.full_name and p.kind = 'internal';

select full_name, email, app_role, auth_user_id is not null as linked
from public.people where app_role is not null order by app_role;
