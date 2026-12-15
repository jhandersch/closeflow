-- Older deployments may retain these tables. No current backend task uses them.
-- Keep the direct service-role grant contract consistent across deployments.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'ai_generations', 'companies', 'deals', 'lead_ai_analysis', 'notes'
  ] loop
    if to_regclass(format('public.%I', table_name)) is not null then
      execute format('revoke all on table public.%I from service_role', table_name);
    end if;
  end loop;
end;
$$;

notify pgrst, 'reload schema';
