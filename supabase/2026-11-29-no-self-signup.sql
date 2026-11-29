-- 🔒 Logins only Goldstone makes (Elie 11/29/26).
-- Two unknown names ("gpg7vt0eq1", "probe.txb") showed up as teammates. They
-- turned out to be leftover rows with no login, but the trigger below did make
-- EVERY new sign-up a full team "member". From now on a login that signs itself up is "pending" = no access
-- anywhere (database rules allow only admin/member/contractor; the app shows
-- "This login isn't set up"). Teammates and contractors added from the app are
-- unaffected — the app sets their role itself.
-- Run once in Supabase → SQL Editor. Also turn OFF Authentication → Sign In /
-- Providers → "Allow new users to sign up".

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    case when lower(new.email) = 'elihassan16@gmail.com' then 'admin' else 'pending' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Clean up names left behind without a login (Supabase → Authentication → Users
-- didn't list "gpg7vt0eq1" or "probe.txb" — their sign-in accounts are gone, only
-- the name rows stayed and showed up in the assign list). A row with no login
-- can't sign in, so removing it changes nothing else; old messages keep names as text.
delete from public.users u where not exists (select 1 from auth.users a where a.id = u.id);
