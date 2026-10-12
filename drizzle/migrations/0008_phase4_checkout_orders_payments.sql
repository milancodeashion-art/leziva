-- ===== Types =====
CREATE TYPE public.order_status AS ENUM ('pending_payment','confirmed','processing','shipped','delivered','cancelled','payment_failed','expired');
CREATE TYPE public.payment_method AS ENUM ('razorpay','cod');
CREATE TYPE public.payment_status AS ENUM ('pending','paid','failed','cod_pending','cod_collected','refunded','needs_review');
CREATE TYPE public.coupon_type AS ENUM ('percent','fixed');

CREATE OR REPLACE FUNCTION public.is_order_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('order_manager','super_admin','support_agent'))
$$;
REVOKE EXECUTE ON FUNCTION public.is_order_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_order_staff(uuid) TO authenticated;

-- ===== Settings (single row, business-configurable) =====
CREATE TABLE public.checkout_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  prices_include_tax boolean NOT NULL DEFAULT true,
  gst_threshold_paise integer NOT NULL DEFAULT 250000 CHECK (gst_threshold_paise > 0),
  gst_low_rate integer NOT NULL DEFAULT 5 CHECK (gst_low_rate BETWEEN 0 AND 28),
  gst_high_rate integer NOT NULL DEFAULT 18 CHECK (gst_high_rate BETWEEN 0 AND 28),
  prepaid_shipping_paise integer NOT NULL DEFAULT 0 CHECK (prepaid_shipping_paise >= 0),
  cod_enabled boolean NOT NULL DEFAULT true,
  cod_shipping_paise integer NOT NULL DEFAULT 8000 CHECK (cod_shipping_paise >= 0),
  cod_max_order_paise integer CHECK (cod_max_order_paise IS NULL OR cod_max_order_paise > 0),
  razorpay_enabled boolean NOT NULL DEFAULT true,
  reservation_minutes integer NOT NULL DEFAULT 30 CHECK (reservation_minutes BETWEEN 5 AND 120),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.checkout_settings TO anon, authenticated;
GRANT UPDATE ON public.checkout_settings TO authenticated;
GRANT ALL ON public.checkout_settings TO service_role;
ALTER TABLE public.checkout_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read checkout settings" ON public.checkout_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Super admin updates checkout settings" ON public.checkout_settings FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

-- ===== Coupons =====
CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{3,20}$'),
  description text CHECK (char_length(description) <= 200),
  type public.coupon_type NOT NULL,
  value integer NOT NULL CHECK (value > 0),
  min_order_paise integer NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
  max_discount_paise integer CHECK (max_discount_paise IS NULL OR max_discount_paise > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit integer CHECK (usage_limit IS NULL OR usage_limit > 0),
  per_user_limit integer NOT NULL DEFAULT 1 CHECK (per_user_limit > 0),
  used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT coupons_percent_range CHECK (type <> 'percent' OR value <= 90),
  CONSTRAINT coupons_window CHECK (starts_at IS NULL OR ends_at IS NULL OR ends_at > starts_at)
);
GRANT SELECT, INSERT, UPDATE ON public.coupons TO authenticated;
GRANT ALL ON public.coupons TO service_role;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Catalog admins manage coupons" ON public.coupons FOR ALL TO authenticated
  USING (public.is_catalog_admin(auth.uid())) WITH CHECK (public.is_catalog_admin(auth.uid()));

-- ===== Orders =====
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles(id),
  idempotency_key text NOT NULL,
  status public.order_status NOT NULL,
  payment_method public.payment_method NOT NULL,
  payment_status public.payment_status NOT NULL,
  email text NOT NULL,
  shipping_address jsonb NOT NULL,
  billing_address jsonb NOT NULL,
  subtotal_paise integer NOT NULL CHECK (subtotal_paise > 0),
  discount_paise integer NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  shipping_paise integer NOT NULL DEFAULT 0 CHECK (shipping_paise >= 0),
  tax_paise integer NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  prices_include_tax boolean NOT NULL,
  total_paise integer NOT NULL CHECK (total_paise > 0),
  currency text NOT NULL DEFAULT 'INR',
  coupon_id uuid REFERENCES public.coupons(id),
  coupon_code text,
  razorpay_order_id text UNIQUE,
  expires_at timestamptz,
  placed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key),
  CONSTRAINT orders_total_consistent CHECK (total_paise = subtotal_paise - discount_paise + shipping_paise)
);
CREATE INDEX orders_user_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX orders_pending_expiry_idx ON public.orders (expires_at) WHERE status = 'pending_payment';
CREATE INDEX orders_status_idx ON public.orders (status, created_at DESC);
CREATE TRIGGER orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id),
  product_id uuid NOT NULL REFERENCES public.products(id),
  sku text NOT NULL,
  product_name text NOT NULL,
  product_slug text NOT NULL,
  size text NOT NULL,
  color text NOT NULL,
  image_url text,
  unit_price_paise integer NOT NULL CHECK (unit_price_paise > 0),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  line_total_paise integer NOT NULL CHECK (line_total_paise > 0),
  discount_paise integer NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  tax_rate integer NOT NULL,
  tax_paise integer NOT NULL CHECK (tax_paise >= 0),
  UNIQUE (order_id, variant_id)
);
CREATE INDEX order_items_variant_idx ON public.order_items (variant_id);

CREATE TABLE public.order_status_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status public.order_status NOT NULL,
  payment_status public.payment_status NOT NULL,
  note text,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_status_history_order_idx ON public.order_status_history (order_id, created_at);

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'razorpay',
  provider_order_id text,
  provider_payment_id text UNIQUE,
  status text NOT NULL CHECK (status IN ('paid','failed')),
  amount_paise integer NOT NULL,
  method text,
  failure_code text,
  failure_reason text,
  signature_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_order_idx ON public.payments (order_id);

CREATE TABLE public.payment_events (
  provider_event_id text PRIMARY KEY,
  provider text NOT NULL DEFAULT 'razorpay',
  event_type text NOT NULL,
  provider_payment_id text,
  provider_order_id text,
  result text,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.coupon_redemptions (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  coupon_id uuid NOT NULL REFERENCES public.coupons(id),
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX coupon_redemptions_coupon_user_idx ON public.coupon_redemptions (coupon_id, user_id);

GRANT SELECT ON public.orders, public.order_items, public.order_status_history, public.payments TO authenticated;
GRANT ALL ON public.orders, public.order_items, public.order_status_history, public.payments, public.payment_events, public.coupon_redemptions TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or staff read orders" ON public.orders FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_order_staff(auth.uid()));
CREATE POLICY "Own or staff read order items" ON public.order_items FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id));
CREATE POLICY "Own or staff read order history" ON public.order_status_history FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id));
CREATE POLICY "Own or staff read payments" ON public.payments FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id));

-- ===== Pricing engine (single source for quote and order placement) =====
CREATE OR REPLACE FUNCTION public._checkout_compute(_uid uuid, _coupon text, _method public.payment_method)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.checkout_settings; cp public.coupons; cid uuid; r record;
  _code text := upper(btrim(COALESCE(_coupon, '')));
  sub bigint := 0; n integer := 0; i integer := 0; disc bigint := 0; allocated bigint := 0;
  alloc bigint; net bigint; rate integer; tax bigint; tax_total bigint := 0;
  ship integer; cerr text; issues boolean := false; lines jsonb := '[]'::jsonb; used integer;
BEGIN
  SELECT * INTO s FROM checkout_settings WHERE id = 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'CHECKOUT_NOT_CONFIGURED'; END IF;
  SELECT id INTO cid FROM carts WHERE user_id = _uid AND status = 'active';
  SELECT COALESCE(sum(COALESCE(v.price_paise, p.price_paise)::bigint * ci.quantity), 0), count(*),
         COALESCE(bool_or(NOT (p.status = 'published' AND v.is_active) OR ci.quantity > GREATEST(v.stock_on_hand - v.stock_reserved, 0)), false)
    INTO sub, n, issues
    FROM cart_items ci JOIN product_variants v ON v.id = ci.variant_id JOIN products p ON p.id = v.product_id
    WHERE ci.cart_id = cid;

  IF _code <> '' THEN
    SELECT * INTO cp FROM coupons WHERE code = _code;
    IF NOT FOUND THEN cerr := 'not_found';
    ELSIF NOT cp.is_active THEN cerr := 'inactive';
    ELSIF cp.starts_at IS NOT NULL AND cp.starts_at > now() THEN cerr := 'not_started';
    ELSIF cp.ends_at IS NOT NULL AND cp.ends_at <= now() THEN cerr := 'expired';
    ELSIF sub < cp.min_order_paise THEN cerr := 'min_order';
    ELSIF cp.usage_limit IS NOT NULL AND cp.used_count >= cp.usage_limit THEN cerr := 'usage_limit';
    ELSE
      SELECT count(*) INTO used FROM coupon_redemptions WHERE coupon_id = cp.id AND user_id = _uid;
      IF used >= cp.per_user_limit THEN cerr := 'per_user_limit'; END IF;
    END IF;
    IF cerr IS NULL THEN
      disc := CASE WHEN cp.type = 'percent' THEN floor(sub * cp.value / 100.0) ELSE cp.value END;
      IF cp.max_discount_paise IS NOT NULL THEN disc := LEAST(disc, cp.max_discount_paise); END IF;
      disc := LEAST(disc, GREATEST(sub - 100, 0));
    END IF;
  END IF;

  ship := CASE WHEN _method = 'cod' THEN s.cod_shipping_paise ELSE s.prepaid_shipping_paise END;

  FOR r IN
    SELECT ci.variant_id, ci.quantity, v.product_id, v.sku, v.size, v.color, p.name, p.slug,
           COALESCE(v.price_paise, p.price_paise) AS price,
           COALESCE((SELECT im.url FROM product_images im WHERE im.id = v.image_id),
                    (SELECT im.url FROM product_images im WHERE im.product_id = p.id ORDER BY im.is_primary DESC, im.sort_order LIMIT 1)) AS image_url
    FROM cart_items ci JOIN product_variants v ON v.id = ci.variant_id JOIN products p ON p.id = v.product_id
    WHERE ci.cart_id = cid ORDER BY ci.created_at, ci.variant_id
  LOOP
    i := i + 1;
    alloc := CASE WHEN i = n THEN disc - allocated WHEN sub > 0 THEN floor(disc * (r.price::bigint * r.quantity) / sub) ELSE 0 END;
    allocated := allocated + alloc;
    net := r.price::bigint * r.quantity - alloc;
    rate := CASE WHEN (net / r.quantity) <= s.gst_threshold_paise THEN s.gst_low_rate ELSE s.gst_high_rate END;
    tax := CASE WHEN s.prices_include_tax THEN round(net * rate / (100.0 + rate)) ELSE round(net * rate / 100.0) END;
    tax_total := tax_total + tax;
    lines := lines || jsonb_build_object(
      'variantId', r.variant_id, 'productId', r.product_id, 'sku', r.sku, 'name', r.name, 'slug', r.slug,
      'size', r.size, 'color', r.color, 'imageUrl', r.image_url, 'unitPricePaise', r.price, 'quantity', r.quantity,
      'lineTotalPaise', r.price::bigint * r.quantity, 'discountPaise', alloc, 'taxRate', rate, 'taxPaise', tax);
  END LOOP;

  RETURN jsonb_build_object(
    'lines', lines, 'subtotalPaise', sub, 'discountPaise', disc, 'shippingPaise', ship,
    'taxPaise', tax_total, 'pricesIncludeTax', s.prices_include_tax,
    'totalPaise', sub - disc + ship + CASE WHEN s.prices_include_tax THEN 0 ELSE tax_total END,
    'couponCode', CASE WHEN _code <> '' AND cerr IS NULL THEN _code END,
    'couponId', CASE WHEN _code <> '' AND cerr IS NULL THEN cp.id END,
    'couponError', cerr, 'hasIssues', issues, 'paymentMethod', _method,
    'codAvailable', s.cod_enabled AND (s.cod_max_order_paise IS NULL OR sub - disc <= s.cod_max_order_paise),
    'razorpayAvailable', s.razorpay_enabled,
    'codShippingPaise', s.cod_shipping_paise, 'prepaidShippingPaise', s.prepaid_shipping_paise);
END $$;
REVOKE EXECUTE ON FUNCTION public._checkout_compute(uuid, text, public.payment_method) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.checkout_quote(_coupon text DEFAULT NULL, _method public.payment_method DEFAULT 'razorpay')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501'; END IF;
  RETURN public._checkout_compute(auth.uid(), left(_coupon, 30), _method);
END $$;
REVOKE EXECUTE ON FUNCTION public.checkout_quote(text, public.payment_method) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.checkout_quote(text, public.payment_method) TO authenticated;

-- ===== Stock + order state helpers (internal) =====
CREATE OR REPLACE FUNCTION public._order_commit_stock(_order uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n integer;
BEGIN
  FOR r IN SELECT variant_id, quantity FROM order_items WHERE order_id = _order ORDER BY variant_id LOOP
    UPDATE product_variants SET stock_on_hand = stock_on_hand - r.quantity, stock_reserved = stock_reserved - r.quantity
      WHERE id = r.variant_id AND stock_reserved >= r.quantity AND stock_on_hand >= r.quantity
      RETURNING stock_on_hand INTO n;
    IF NOT FOUND THEN RAISE EXCEPTION 'STOCK_COMMIT_FAILED'; END IF;
    INSERT INTO inventory_movements (variant_id, delta, reason, note, stock_after) VALUES (r.variant_id, -r.quantity, 'order', _order::text, n);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public._order_release(_order uuid, _status public.order_status, _note text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.orders;
BEGIN
  SELECT * INTO o FROM orders WHERE id = _order FOR UPDATE;
  IF NOT FOUND OR o.status <> 'pending_payment' OR o.payment_status = 'paid' THEN RETURN false; END IF;
  UPDATE product_variants v SET stock_reserved = v.stock_reserved - i.quantity
    FROM order_items i WHERE i.order_id = _order AND v.id = i.variant_id;
  IF o.coupon_id IS NOT NULL THEN
    UPDATE coupons SET used_count = GREATEST(used_count - 1, 0) WHERE id = o.coupon_id;
    DELETE FROM coupon_redemptions WHERE order_id = _order;
  END IF;
  UPDATE orders SET status = _status, payment_status = CASE WHEN _status = 'payment_failed' THEN 'failed'::payment_status ELSE payment_status END, expires_at = NULL WHERE id = _order;
  INSERT INTO order_status_history (order_id, status, payment_status, note, actor_id)
    SELECT id, status, payment_status, _note, auth.uid() FROM orders WHERE id = _order;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.expire_stale_orders()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n integer := 0;
BEGIN
  FOR r IN SELECT id FROM orders WHERE status = 'pending_payment' AND expires_at < now() ORDER BY expires_at LIMIT 200 LOOP
    IF public._order_release(r.id, 'expired', 'Payment window expired; stock released') THEN n := n + 1; END IF;
  END LOOP;
  RETURN n;
END $$;

-- ===== Place order (customer) =====
CREATE OR REPLACE FUNCTION public.place_order(_address uuid, _method public.payment_method, _coupon text, _idempotency_key text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid(); s public.checkout_settings; ex public.orders; a public.addresses; cid uuid; q jsonb;
  oid uuid; onum text; nlines integer; nres integer; cp public.coupons; em text; addr jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501'; END IF;
  IF _idempotency_key IS NULL OR _idempotency_key !~ '^[A-Za-z0-9-]{16,64}$' THEN RAISE EXCEPTION 'INVALID_REQUEST' USING ERRCODE = '22023'; END IF;
  SELECT * INTO ex FROM orders WHERE user_id = uid AND idempotency_key = _idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('orderId', ex.id, 'orderNumber', ex.order_number, 'totalPaise', ex.total_paise,
      'status', ex.status, 'paymentMethod', ex.payment_method, 'razorpayOrderId', ex.razorpay_order_id, 'replay', true);
  END IF;
  PERFORM public.expire_stale_orders();
  SELECT * INTO s FROM checkout_settings WHERE id = 1;
  IF _method = 'cod' AND NOT s.cod_enabled THEN RAISE EXCEPTION 'COD_UNAVAILABLE'; END IF;
  IF _method = 'razorpay' AND NOT s.razorpay_enabled THEN RAISE EXCEPTION 'ONLINE_PAYMENT_UNAVAILABLE'; END IF;
  SELECT * INTO a FROM addresses WHERE id = _address AND user_id = uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'ADDRESS_NOT_FOUND'; END IF;
  SELECT email INTO em FROM profiles WHERE id = uid;

  SELECT id INTO cid FROM carts WHERE user_id = uid AND status = 'active' FOR UPDATE;
  IF cid IS NULL THEN RAISE EXCEPTION 'CART_EMPTY'; END IF;
  PERFORM 1 FROM product_variants WHERE id IN (SELECT variant_id FROM cart_items WHERE cart_id = cid) ORDER BY id FOR UPDATE;

  q := public._checkout_compute(uid, left(_coupon, 30), _method);
  nlines := jsonb_array_length(q->'lines');
  IF nlines = 0 THEN RAISE EXCEPTION 'CART_EMPTY'; END IF;
  IF (q->>'hasIssues')::boolean THEN RAISE EXCEPTION 'CART_HAS_ISSUES'; END IF;
  IF q->>'couponError' IS NOT NULL THEN RAISE EXCEPTION 'COUPON_INVALID' USING DETAIL = q->>'couponError'; END IF;
  IF _method = 'cod' AND NOT (q->>'codAvailable')::boolean THEN RAISE EXCEPTION 'COD_UNAVAILABLE'; END IF;

  IF q->>'couponId' IS NOT NULL THEN
    SELECT * INTO cp FROM coupons WHERE id = (q->>'couponId')::uuid FOR UPDATE;
    IF cp.usage_limit IS NOT NULL AND cp.used_count >= cp.usage_limit THEN RAISE EXCEPTION 'COUPON_INVALID' USING DETAIL = 'usage_limit'; END IF;
    UPDATE coupons SET used_count = used_count + 1 WHERE id = cp.id;
  END IF;

  addr := jsonb_build_object('fullName', a.full_name, 'phone', a.phone, 'line1', a.line1, 'line2', a.line2,
    'city', a.city, 'state', a.state, 'pincode', a.pincode, 'country', 'IN');
  onum := 'LZ' || to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));

  INSERT INTO orders (order_number, user_id, idempotency_key, status, payment_method, payment_status, email,
    shipping_address, billing_address, subtotal_paise, discount_paise, shipping_paise, tax_paise, prices_include_tax,
    total_paise, coupon_id, coupon_code, expires_at)
  VALUES (onum, uid, _idempotency_key,
    CASE WHEN _method = 'cod' THEN 'confirmed'::order_status ELSE 'pending_payment'::order_status END, _method,
    CASE WHEN _method = 'cod' THEN 'cod_pending'::payment_status ELSE 'pending'::payment_status END, em,
    addr, addr, (q->>'subtotalPaise')::int, (q->>'discountPaise')::int, (q->>'shippingPaise')::int, (q->>'taxPaise')::int,
    (q->>'pricesIncludeTax')::boolean, (q->>'totalPaise')::int, (q->>'couponId')::uuid, q->>'couponCode',
    CASE WHEN _method = 'razorpay' THEN now() + make_interval(mins => s.reservation_minutes) END)
  RETURNING id INTO oid;

  INSERT INTO order_items (order_id, variant_id, product_id, sku, product_name, product_slug, size, color, image_url,
    unit_price_paise, quantity, line_total_paise, discount_paise, tax_rate, tax_paise)
  SELECT oid, l."variantId", l."productId", l.sku, l.name, l.slug, l.size, l.color, l."imageUrl",
    l."unitPricePaise", l.quantity, l."lineTotalPaise", l."discountPaise", l."taxRate", l."taxPaise"
  FROM jsonb_to_recordset(q->'lines') AS l("variantId" uuid, "productId" uuid, sku text, name text, slug text, size text,
    color text, "imageUrl" text, "unitPricePaise" int, quantity int, "lineTotalPaise" int, "discountPaise" int, "taxRate" int, "taxPaise" int);

  UPDATE product_variants v SET stock_reserved = v.stock_reserved + i.quantity
    FROM order_items i WHERE i.order_id = oid AND v.id = i.variant_id AND v.stock_on_hand - v.stock_reserved >= i.quantity;
  GET DIAGNOSTICS nres = ROW_COUNT;
  IF nres <> nlines THEN RAISE EXCEPTION 'INSUFFICIENT_STOCK'; END IF;

  IF q->>'couponId' IS NOT NULL THEN
    INSERT INTO coupon_redemptions (order_id, coupon_id, user_id) VALUES (oid, (q->>'couponId')::uuid, uid);
  END IF;

  IF _method = 'cod' THEN
    PERFORM public._order_commit_stock(oid);
    DELETE FROM cart_items WHERE cart_id = cid;
  END IF;
  INSERT INTO order_status_history (order_id, status, payment_status, note, actor_id)
    SELECT id, status, payment_status, 'Order placed', uid FROM orders WHERE id = oid;
  PERFORM public.write_audit(uid, 'order.place', 'order', oid::text, NULL, jsonb_build_object('method', _method, 'total', q->'totalPaise'));

  RETURN jsonb_build_object('orderId', oid, 'orderNumber', onum, 'totalPaise', (q->>'totalPaise')::int,
    'status', CASE WHEN _method = 'cod' THEN 'confirmed' ELSE 'pending_payment' END, 'paymentMethod', _method,
    'razorpayOrderId', NULL, 'replay', false);
END $$;
REVOKE EXECUTE ON FUNCTION public.place_order(uuid, public.payment_method, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order(uuid, public.payment_method, text, text) TO authenticated;

-- Customer can abandon their own unpaid order (e.g. gateway order creation failed).
CREATE OR REPLACE FUNCTION public.cancel_pending_order(_order uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM orders WHERE id = _order AND user_id = auth.uid()) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  RETURN public._order_release(_order, 'cancelled', 'Cancelled before payment');
END $$;
REVOKE EXECUTE ON FUNCTION public.cancel_pending_order(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_pending_order(uuid) TO authenticated;

-- ===== Payment gateway callbacks (server/service role only) =====
CREATE OR REPLACE FUNCTION public.attach_gateway_order(_order uuid, _gateway_order text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE orders SET razorpay_order_id = _gateway_order WHERE id = _order AND status = 'pending_payment' AND razorpay_order_id IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.mark_order_paid(_gateway_order text, _payment_id text, _amount integer, _method text, _signature_verified boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.orders; ok boolean := true; r record;
BEGIN
  SELECT * INTO o FROM orders WHERE razorpay_order_id = _gateway_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND'; END IF;
  IF o.payment_status = 'paid' THEN RETURN 'already_paid'; END IF;
  IF _amount <> o.total_paise THEN RAISE EXCEPTION 'AMOUNT_MISMATCH'; END IF;
  INSERT INTO payments (order_id, provider_order_id, provider_payment_id, status, amount_paise, method, signature_verified)
    VALUES (o.id, _gateway_order, _payment_id, 'paid', _amount, left(_method, 40), _signature_verified)
    ON CONFLICT (provider_payment_id) DO NOTHING;
  IF o.status = 'pending_payment' THEN
    PERFORM public._order_commit_stock(o.id);
    UPDATE orders SET status = 'confirmed', payment_status = 'paid', expires_at = NULL WHERE id = o.id;
  ELSE
    -- Paid after the reservation lapsed: try to take stock directly, otherwise flag for refund review.
    FOR r IN SELECT variant_id, quantity FROM order_items WHERE order_id = o.id LOOP
      IF NOT EXISTS (SELECT 1 FROM product_variants WHERE id = r.variant_id AND stock_on_hand - stock_reserved >= r.quantity) THEN ok := false; END IF;
    END LOOP;
    IF ok THEN
      UPDATE product_variants v SET stock_reserved = v.stock_reserved + i.quantity FROM order_items i WHERE i.order_id = o.id AND v.id = i.variant_id;
      PERFORM public._order_commit_stock(o.id);
      UPDATE orders SET status = 'confirmed', payment_status = 'paid' WHERE id = o.id;
    ELSE
      UPDATE orders SET payment_status = 'needs_review' WHERE id = o.id;
    END IF;
  END IF;
  DELETE FROM cart_items ci USING carts c, order_items i
    WHERE c.id = ci.cart_id AND c.user_id = o.user_id AND c.status = 'active' AND i.order_id = o.id AND i.variant_id = ci.variant_id;
  INSERT INTO order_status_history (order_id, status, payment_status, note)
    SELECT id, status, payment_status, 'Payment received' FROM orders WHERE id = o.id;
  RETURN CASE WHEN o.status = 'pending_payment' OR ok THEN 'paid' ELSE 'needs_review' END;
END $$;

CREATE OR REPLACE FUNCTION public.record_payment_failure(_gateway_order text, _payment_id text, _amount integer, _code text, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE oid uuid;
BEGIN
  SELECT id INTO oid FROM orders WHERE razorpay_order_id = _gateway_order;
  IF oid IS NULL THEN RETURN; END IF;
  INSERT INTO payments (order_id, provider_order_id, provider_payment_id, status, amount_paise, failure_code, failure_reason)
    VALUES (oid, _gateway_order, _payment_id, 'failed', COALESCE(_amount, 0), left(_code, 80), left(_reason, 300))
    ON CONFLICT (provider_payment_id) DO NOTHING;
END $$;

REVOKE EXECUTE ON FUNCTION public._order_commit_stock(uuid), public._order_release(uuid, public.order_status, text),
  public.expire_stale_orders(), public.attach_gateway_order(uuid, text),
  public.mark_order_paid(text, text, integer, text, boolean), public.record_payment_failure(text, text, integer, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_stale_orders(), public.attach_gateway_order(uuid, text),
  public.mark_order_paid(text, text, integer, text, boolean), public.record_payment_failure(text, text, integer, text, text)
  TO service_role;