-- The application uses create_workspace_with_limit for workspace onboarding.
-- Retire this older SECURITY DEFINER RPC from browser roles; its one-workspace
-- check is not serialized and can be raced by concurrent authenticated calls.
revoke all on function public.create_onboarding_workspace(text, text, text, text)
from public, anon, authenticated;
