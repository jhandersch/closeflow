-- The application uses the lead-dependent RPCs, which also maintain linked
-- calendar events. These older task-only wrappers have no application caller.
-- Keep the functions for internal/owner use, but remove their PostgREST surface.
revoke all on function public.soft_delete_lead_tasks(uuid, uuid, timestamptz)
from public, anon, authenticated;

revoke all on function public.restore_lead_tasks(uuid, uuid)
from public, anon, authenticated;
