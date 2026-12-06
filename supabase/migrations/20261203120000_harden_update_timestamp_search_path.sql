-- The trigger only assigns NEW.updated_at using pg_catalog.now(). Pin name
-- resolution to trusted schemas so caller-controlled schemas are not searched.
alter function public.update_updated_at_column()
set search_path = pg_catalog, pg_temp;
