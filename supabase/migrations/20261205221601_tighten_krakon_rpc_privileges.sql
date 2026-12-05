-- Keep SECURITY DEFINER RPCs unavailable to anonymous users.
revoke execute on function public.krakon_create_business(text, char, char, text, text, text) from anon, public;
revoke execute on function public.krakon_has_permission(uuid, text) from anon, public;
grant execute on function public.krakon_create_business(text, char, char, text, text, text) to authenticated;
grant execute on function public.krakon_has_permission(uuid, text) to authenticated;
