-- store_api: the API's own database login, used through DATABASE_URL (postgres.js).
--
-- No BYPASSRLS and no DDL. RLS stays on for every table; a policy per table lets this role (and
-- only this role) through. anon and authenticated still get nothing.
-- Give it a password after migrating, then put it in DATABASE_URL:
--   alter role store_api with login password '...';

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'store_api') then
    create role store_api nologin;
  end if;
end
$$;

grant usage on schema public to store_api;

do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'products', 'product_variants', 'accounts', 'wishlist_items',
    'reviews', 'coupons', 'orders', 'order_items', 'order_events',
    'subscribers', 'contact_messages', 'rate_limits'
  ] loop
    execute format('grant select, insert, update, delete on public.%I to store_api', t);
    execute format('create policy store_api_all on public.%I to store_api using (true) with check (true)', t);
  end loop;
end;
$$;

grant select on public.product_rating_stats to store_api;
grant usage on sequence public.order_events_id_seq to store_api;

grant execute on function public.rate_limit_hit(text, int, int) to store_api;
grant execute on function public.create_order(jsonb, jsonb) to store_api;
grant execute on function public.set_order_status(text, text, text, text[], boolean, text, text) to store_api;
grant execute on function public.expire_unpaid_orders() to store_api;
grant execute on function public.save_product(jsonb, jsonb) to store_api;
grant execute on function public.set_wishlist(text, text[]) to store_api;

alter role store_api set statement_timeout = '10s';
alter role store_api set lock_timeout = '5s';
alter role store_api set idle_in_transaction_session_timeout = '15s';
