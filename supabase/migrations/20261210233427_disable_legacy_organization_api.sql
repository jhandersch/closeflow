-- The legacy organization model is no longer imported by the application.
-- Its direct RLS policies allow member/role/invite operations without the
-- current workspace API's AAL2 enforcement. Keep data and schema intact, but
-- close the unused PostgREST/RPC surface for client roles.

revoke all privileges on table
  public.organizations,
  public.organization_members,
  public.organization_invites,
  public.organization_audit_events
from public, anon, authenticated;

revoke all on function public.is_organization_member(uuid)
from public, anon, authenticated;
revoke all on function public.is_organization_manager(uuid)
from public, anon, authenticated;
revoke all on function public.create_organization_invite(uuid, text, text, integer)
from public, anon, authenticated;
revoke all on function public.accept_organization_invite(uuid, text, text, text)
from public, anon, authenticated;
