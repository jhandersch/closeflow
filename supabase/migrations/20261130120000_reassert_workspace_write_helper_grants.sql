-- Reassert the intended client boundary for this RLS helper.
-- Some reconstructed/local schemas retained the default PUBLIC EXECUTE ACL
-- despite the earlier grant migration. Keep authenticated RLS callers intact.
revoke all on function public.can_write_workspace(uuid) from public, anon;
grant execute on function public.can_write_workspace(uuid) to authenticated;
