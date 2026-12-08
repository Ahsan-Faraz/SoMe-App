-- The cached profile builder (getProfileSchema, admin client) reads communities.required_builtins
-- (20261208130000_required_basics.sql): service_role reads only the columns granted to it.
grant select (required_builtins) on public.communities to service_role;
