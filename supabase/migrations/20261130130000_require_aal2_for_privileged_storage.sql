-- Keep non-privileged workspace member file access unchanged, but require a
-- Supabase AAL2 session for owners and admins on every direct Storage path.
create or replace function public.can_access_workspace_file_folder(p_folder text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_role text;
begin
  if auth.uid() is null
    or p_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  v_role := public.workspace_role_of(p_folder::uuid);
  if v_role is null then
    return false;
  end if;

  if lower(v_role) in ('owner', 'admin')
    and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.can_access_workspace_file_folder(text) from public, anon;
grant execute on function public.can_access_workspace_file_folder(text) to authenticated;

drop policy if exists closeflow_files_workspace_read on storage.objects;
create policy closeflow_files_workspace_read
on storage.objects for select to authenticated
using (
  bucket_id = 'closeflow-files'
  and public.can_access_workspace_file_folder((storage.foldername(name))[1])
);

drop policy if exists closeflow_files_workspace_insert on storage.objects;
create policy closeflow_files_workspace_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'closeflow-files'
  and public.can_access_workspace_file_folder((storage.foldername(name))[1])
);

drop policy if exists closeflow_files_workspace_delete on storage.objects;
create policy closeflow_files_workspace_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'closeflow-files'
  and public.can_access_workspace_file_folder((storage.foldername(name))[1])
);
