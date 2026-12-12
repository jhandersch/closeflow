-- The authenticated Storage API can be called without passing through the
-- application file validator. Deny direct user writes to this bucket; the
-- server route validates bytes, membership, role, AAL2, size, and rate limits
-- before using its server-only service-role client.
create policy closeflow_files_deny_direct_user_insert
on storage.objects as restrictive
for insert to authenticated
with check (bucket_id <> 'closeflow-files');

create policy closeflow_files_deny_direct_user_delete
on storage.objects as restrictive
for delete to authenticated
using (bucket_id <> 'closeflow-files');

create policy closeflow_files_deny_direct_user_update
on storage.objects as restrictive
for update to authenticated
using (bucket_id <> 'closeflow-files')
with check (bucket_id <> 'closeflow-files');
