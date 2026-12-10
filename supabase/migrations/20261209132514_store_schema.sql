-- Gods Plan Supplement store schema.
--
-- Access model: the browser never talks to Supabase directly. The Bun API
-- (apps/api) is the only client and connects with the project's secret key
-- (service_role). So every table has RLS switched on with no policies, and
-- anon / authenticated get no grants: the Data API exposes nothing publicly.
--
-- Money is whole rupees (integer), timestamps are timestamptz.
-- IDs are short text ids made by the API (p-…, u_…, o_…), so existing
-- product, variant and order ids keep working.

-- ---------- catalogue ----------
create table public.categories (
  id text primary key,
  name text not null,
  tagline text not null default '',
  sort smallint not null default 0
);

create table public.products (
  id text primary key,
  slug text not null unique,
  name text not null,
  brand text not null,
  category_id text not null references public.categories (id),
  image text not null,
  thumb text,
  hero_color text,
  headline text[] not null default '{}',
  flavor text not null default '',
  tags text[] not null default '{}',
  badge text not null default '',
  description text not null default '',
  highlights jsonb not null default '[]',
  nutrition jsonb not null default '[]',
  how_to_use text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index products_category_idx on public.products (category_id) where active;

create table public.product_variants (
  id text primary key,
  product_id text not null references public.products (id) on delete cascade,
  label text not null,
  price integer not null check (price > 0),
  mrp integer not null check (mrp >= price),
  stock integer not null default 0 check (stock >= 0),
  sort smallint not null default 0
);
create index product_variants_product_idx on public.product_variants (product_id);

-- ---------- accounts ----------
-- Customers log in with a 10-digit mobile number and a password; the admin
-- logs in with an email. Passwords are scrypt hashes made by the API.
create table public.accounts (
  id text primary key,
  name text not null,
  email text,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'admin')),
  password_hash text not null,
  addresses jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create unique index accounts_phone_key on public.accounts (phone) where phone is not null;
create unique index accounts_email_key on public.accounts (lower(email)) where email is not null;

create table public.wishlist_items (
  account_id text not null references public.accounts (id) on delete cascade,
  product_id text not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (account_id, product_id)
);
create index wishlist_items_product_idx on public.wishlist_items (product_id);

-- ---------- reviews ----------
create table public.reviews (
  id text primary key,
  product_id text not null references public.products (id) on delete cascade,
  account_id text references public.accounts (id) on delete set null,
  name text not null,
  city text not null default '',
  rating smallint not null check (rating between 1 and 5),
  body text not null,
  verified boolean not null default false,
  created_at timestamptz not null default now()
);
create index reviews_product_idx on public.reviews (product_id, created_at desc);
create index reviews_account_idx on public.reviews (account_id);

-- Rating per product for listings. security_invoker so it never bypasses RLS.
create view public.product_rating_stats with (security_invoker = true) as
  select product_id,
         round(avg(rating)::numeric, 1)::float8 as rating,
         count(*)::int as review_count
  from public.reviews
  group by product_id;

-- ---------- coupons ----------
create table public.coupons (
  code text primary key check (code = upper(code)),
  type text not null check (type in ('percent', 'flat')),
  value integer not null check (value > 0),
  min_subtotal integer not null default 0,
  max_discount integer,
  description text not null default '',
  active boolean not null default true
);

-- ---------- orders ----------
create table public.orders (
  id text primary key,
  number text not null unique,
  access_key text not null,
  account_id text references public.accounts (id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  address jsonb not null,
  subtotal integer not null,
  discount integer not null default 0,
  coupon text,
  shipping integer not null default 0,
  total integer not null,
  payment_method text not null check (payment_method in ('online', 'cod')),
  payment_status text not null check (payment_status in ('due_on_delivery', 'awaiting', 'paid', 'failed', 'refund_initiated')),
  -- Razorpay payment id once paid (or a gateway reference).
  payment_ref text,
  -- The Razorpay order created for this order's checkout.
  razorpay_order_id text unique,
  status text not null check (status in ('pending_payment', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled')),
  restocked boolean not null default false,
  created_at timestamptz not null default now()
);
create index orders_account_idx on public.orders (account_id, created_at desc);
create index orders_created_idx on public.orders (created_at desc);
create index orders_pending_idx on public.orders (created_at) where status = 'pending_payment';
create index orders_track_idx on public.orders (number, customer_phone);

-- Lines are a snapshot of what was bought, so they keep no foreign key to
-- variants: editing or removing a product never changes a past order.
create table public.order_items (
  order_id text not null references public.orders (id) on delete cascade,
  line_no smallint not null,
  product_id text not null,
  variant_id text not null,
  name text not null,
  brand text not null,
  variant text not null,
  flavor text not null default '',
  image text not null,
  slug text not null,
  price integer not null,
  mrp integer not null,
  qty integer not null check (qty > 0),
  line_total integer not null,
  primary key (order_id, line_no)
);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id text not null references public.orders (id) on delete cascade,
  status text not null,
  note text,
  at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, at);

-- ---------- marketing ----------
create table public.subscribers (
  email text primary key,
  created_at timestamptz not null default now()
);

create table public.contact_messages (
  id text primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- ---------- rate limits ----------
create table public.rate_limits (
  key text primary key,
  count integer not null,
  reset_at timestamptz not null
);
create index rate_limits_reset_idx on public.rate_limits (reset_at);

-- =====================================================================
-- Functions. All are SECURITY INVOKER and callable by service_role only.
-- =====================================================================

-- Counts one hit against `key` in a fixed window. Returns true while the
-- count is within `p_limit`. Atomic, so limits hold across API instances.
create function public.rate_limit_hit(p_key text, p_limit int, p_window_ms int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_count int;
begin
  insert into public.rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_ms / 1000.0))
  on conflict (key) do update
    set count = case when r.reset_at <= now() then 1 else r.count + 1 end,
        reset_at = case when r.reset_at <= now() then excluded.reset_at else r.reset_at end
  returning count into v_count;

  -- Light housekeeping: drop a few expired windows each call.
  delete from public.rate_limits
  where key in (select key from public.rate_limits where reset_at <= now() limit 50);

  return v_count <= p_limit;
end;
$$;

-- Places an order in one transaction: takes the stock (failing if any line
-- is short), then writes the order, its lines and the first history entry.
-- p_order: { id, number, access_key, account_id, customer_name, customer_email,
--   customer_phone, address, subtotal, discount, coupon, shipping, total,
--   payment_method, payment_status, status }
-- p_items: [{ product_id, variant_id, name, brand, variant, flavor, image,
--   slug, price, mrp, qty, line_total }]
create function public.create_order(p_order jsonb, p_items jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_item jsonb;
  v_line smallint := 0;
begin
  -- Lock variants in a fixed order so concurrent checkouts cannot deadlock.
  for v_item in
    select value from jsonb_array_elements(p_items) order by value->>'variant_id'
  loop
    update public.product_variants
       set stock = stock - (v_item->>'qty')::int
     where id = v_item->>'variant_id'
       and product_id = v_item->>'product_id'
       and stock >= (v_item->>'qty')::int;
    if not found then
      raise exception 'OUT_OF_STOCK:%', v_item->>'name' using errcode = 'P0001';
    end if;
  end loop;

  insert into public.orders (
    id, number, access_key, account_id, customer_name, customer_email, customer_phone,
    address, subtotal, discount, coupon, shipping, total,
    payment_method, payment_status, status
  ) values (
    p_order->>'id', p_order->>'number', p_order->>'access_key', p_order->>'account_id',
    p_order->>'customer_name', p_order->>'customer_email', p_order->>'customer_phone',
    p_order->'address', (p_order->>'subtotal')::int, (p_order->>'discount')::int,
    p_order->>'coupon', (p_order->>'shipping')::int, (p_order->>'total')::int,
    p_order->>'payment_method', p_order->>'payment_status', p_order->>'status'
  );

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_line := v_line + 1;
    insert into public.order_items (
      order_id, line_no, product_id, variant_id, name, brand, variant, flavor,
      image, slug, price, mrp, qty, line_total
    ) values (
      p_order->>'id', v_line, v_item->>'product_id', v_item->>'variant_id',
      v_item->>'name', v_item->>'brand', v_item->>'variant', coalesce(v_item->>'flavor', ''),
      v_item->>'image', v_item->>'slug', (v_item->>'price')::int, (v_item->>'mrp')::int,
      (v_item->>'qty')::int, (v_item->>'line_total')::int
    );
  end loop;

  insert into public.order_events (order_id, status) values (p_order->>'id', p_order->>'status');
  return p_order->>'id';
end;
$$;

-- Moves an order to a new status in one transaction.
--  p_allowed_from: when given, the current status must be one of these,
--    otherwise STATUS_CONFLICT is raised (stops double payments / cancels).
--  p_restock: put the order's stock back (only ever once per order).
--  p_payment_status / p_payment_ref: optional payment updates.
create function public.set_order_status(
  p_order_id text,
  p_status text,
  p_note text default null,
  p_allowed_from text[] default null,
  p_restock boolean default false,
  p_payment_status text default null,
  p_payment_ref text default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_allowed_from is not null and not (v_order.status = any (p_allowed_from)) then
    raise exception 'STATUS_CONFLICT:%', v_order.status using errcode = 'P0001';
  end if;

  if p_restock and not v_order.restocked then
    update public.product_variants v
       set stock = v.stock + i.qty
      from public.order_items i
     where i.order_id = p_order_id and v.id = i.variant_id;
  end if;

  update public.orders
     set status = p_status,
         restocked = restocked or p_restock,
         payment_status = coalesce(p_payment_status, payment_status),
         payment_ref = coalesce(p_payment_ref, payment_ref)
   where id = p_order_id;

  insert into public.order_events (order_id, status, note) values (p_order_id, p_status, p_note);
end;
$$;

-- Unpaid online orders hold stock for 30 minutes, then are cancelled and
-- restocked. Returns how many were expired.
create function public.expire_unpaid_orders()
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_id text;
  v_count int := 0;
begin
  for v_id in
    select id from public.orders
     where status = 'pending_payment' and created_at < now() - interval '30 minutes'
     for update skip locked
  loop
    perform public.set_order_status(v_id, 'cancelled', 'Payment not completed in time',
                                    array['pending_payment'], true, 'failed');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Saves a product and its sizes in one go. Sizes missing from p_variants are
-- removed (past orders keep their own copy of the line).
create function public.save_product(p_product jsonb, p_variants jsonb)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.products (
    id, slug, name, brand, category_id, image, thumb, hero_color, headline, flavor,
    tags, badge, description, highlights, nutrition, how_to_use, active
  ) values (
    p_product->>'id', p_product->>'slug', p_product->>'name', p_product->>'brand',
    p_product->>'category_id', p_product->>'image', p_product->>'thumb', p_product->>'hero_color',
    array(select jsonb_array_elements_text(coalesce(p_product->'headline', '[]'))),
    coalesce(p_product->>'flavor', ''),
    array(select jsonb_array_elements_text(coalesce(p_product->'tags', '[]'))),
    coalesce(p_product->>'badge', ''), coalesce(p_product->>'description', ''),
    coalesce(p_product->'highlights', '[]'), coalesce(p_product->'nutrition', '[]'),
    coalesce(p_product->>'how_to_use', ''), coalesce((p_product->>'active')::boolean, true)
  )
  on conflict (id) do update set
    name = excluded.name, brand = excluded.brand, category_id = excluded.category_id,
    image = excluded.image, thumb = excluded.thumb, hero_color = excluded.hero_color,
    headline = excluded.headline, flavor = excluded.flavor, tags = excluded.tags,
    badge = excluded.badge, description = excluded.description,
    highlights = excluded.highlights, nutrition = excluded.nutrition,
    how_to_use = excluded.how_to_use, active = excluded.active;

  delete from public.product_variants
   where product_id = p_product->>'id'
     and id not in (select value->>'id' from jsonb_array_elements(p_variants));

  insert into public.product_variants (id, product_id, label, price, mrp, stock, sort)
  select v.value->>'id', p_product->>'id', v.value->>'label', (v.value->>'price')::int,
         (v.value->>'mrp')::int, (v.value->>'stock')::int, (v.ordinality - 1)::smallint
    from jsonb_array_elements(p_variants) with ordinality as v
  on conflict (id) do update set
    label = excluded.label, price = excluded.price, mrp = excluded.mrp,
    stock = excluded.stock, sort = excluded.sort;
end;
$$;

-- Replaces an account's wishlist. Unknown or inactive products are ignored.
create function public.set_wishlist(p_account_id text, p_product_ids text[])
returns text[]
language plpgsql
set search_path = ''
as $$
begin
  delete from public.wishlist_items
   where account_id = p_account_id and product_id <> all (p_product_ids);
  -- One statement shares one now(); offset by list position to keep the customer's order.
  insert into public.wishlist_items (account_id, product_id, created_at)
  select p_account_id, p.id, now() + w.ord * interval '1 microsecond'
    from unnest(p_product_ids) with ordinality as w (product_id, ord)
    join public.products p on p.id = w.product_id and p.active
  on conflict do nothing;
  return array(select product_id from public.wishlist_items
                where account_id = p_account_id order by created_at);
end;
$$;

-- =====================================================================
-- Access: RLS on everywhere, nothing for anon/authenticated, everything
-- for service_role (the API). New public tables are not exposed by default,
-- so the grants below are explicit.
-- =====================================================================
do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'products', 'product_variants', 'accounts', 'wishlist_items',
    'reviews', 'coupons', 'orders', 'order_items', 'order_events',
    'subscribers', 'contact_messages', 'rate_limits'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end;
$$;

revoke all on public.product_rating_stats from anon, authenticated;
grant select on public.product_rating_stats to service_role;
grant usage on sequence public.order_events_id_seq to service_role;

revoke execute on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
revoke execute on function public.create_order(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.set_order_status(text, text, text, text[], boolean, text, text) from public, anon, authenticated;
revoke execute on function public.expire_unpaid_orders() from public, anon, authenticated;
revoke execute on function public.save_product(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.set_wishlist(text, text[]) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;
grant execute on function public.create_order(jsonb, jsonb) to service_role;
grant execute on function public.set_order_status(text, text, text, text[], boolean, text, text) to service_role;
grant execute on function public.expire_unpaid_orders() to service_role;
grant execute on function public.save_product(jsonb, jsonb) to service_role;
grant execute on function public.set_wishlist(text, text[]) to service_role;

-- ---------- storage: product photos uploaded from the admin page ----------
-- Public read (they are shown on the shop); only the API (secret key) writes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 4194304, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
