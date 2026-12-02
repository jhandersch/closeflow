-- Enforce the workspace's read-only viewer boundary at the Storage API itself.
-- Owner/admin writes also require AAL2, including direct Storage requests.
create or replace function public.can_write_workspace_file_folder(p_folder text)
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

  v_role := lower(coalesce(public.workspace_role_of(p_folder::uuid), ''));
  if v_role = '' or v_role = 'viewer' then
    return false;
  end if;

  if v_role in ('owner', 'admin')
    and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.can_write_workspace_file_folder(text) from public, anon;
grant execute on function public.can_write_workspace_file_folder(text) to authenticated;

drop policy if exists closeflow_files_workspace_insert on storage.objects;
create policy closeflow_files_workspace_insert
on storage.objects for insert to authenticated
with check (
  bucket_id = 'closeflow-files'
  and public.can_write_workspace_file_folder((storage.foldername(name))[1])
);

drop policy if exists closeflow_files_workspace_delete on storage.objects;
create policy closeflow_files_workspace_delete
on storage.objects for delete to authenticated
using (
  bucket_id = 'closeflow-files'
  and public.can_write_workspace_file_folder((storage.foldername(name))[1])
);
