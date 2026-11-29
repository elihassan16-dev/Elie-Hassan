-- 🔒 Logins only Goldstone makes (Elie 11/29/26).
-- Two strangers ("gpg7vt0eq1", "probe.txb") had signed themselves up through
-- Supabase's open sign-up, and this trigger made every new login a full team
-- "member". From now on a login that signs itself up is "pending" = no access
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

-- Take access away from the two self-made logins right now (they can also be
-- removed for good in the app: Settings → Team → 🔔 → Remove … login).
update public.users set role = 'pending' where name in ('gpg7vt0eq1', 'probe.txb');
