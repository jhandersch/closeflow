-- Read-only inventory for the quarterly access review. No identities are returned.
select
  to_char(now() at time zone 'Europe/Berlin', 'YYYY-MM-DD') as review_date,
  (select count(*) from auth.users) as auth_accounts,
  (select count(*) from auth.users where email_confirmed_at is not null) as confirmed_accounts,
  (select count(distinct user_id) from auth.mfa_factors where status = 'verified') as accounts_with_verified_mfa,
  (select count(*) from public.workspace_members) as memberships,
  (select count(distinct user_id) from public.workspace_members) as distinct_members,
  (select count(*) from public.workspace_invites where accepted_at is null and expires_at > now()) as pending_invites,
  coalesce((
    select jsonb_object_agg(role, total)
    from (select role, count(*) as total from public.workspace_members group by role) roles
  ), '{}'::jsonb) as memberships_by_role;
