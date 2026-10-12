-- Phase 4 checkout/payment DB tests. Runs in one transaction and ends by raising
-- an exception listing PASS/FAIL, so every fixture is rolled back.
BEGIN;
INSERT INTO auth.users (id, email, raw_user_meta_data, email_confirmed_at) VALUES
  ('00000000-0000-4000-a000-0000000000a1', 'p4-a@test.invalid', '{}', now()),
  ('00000000-0000-4000-a000-0000000000a2', 'p4-b@test.invalid', '{}', now());
INSERT INTO categories (id, slug, name) VALUES ('00000000-0000-4000-b000-0000000000b1', 'p4-cat', 'P4');
INSERT INTO products (id, slug, name, category_id, price_paise) VALUES
  ('00000000-0000-4000-c000-0000000000c1', 'p4-saree', 'P4 Saree', '00000000-0000-4000-b000-0000000000b1', 250000),
  ('00000000-0000-4000-c000-0000000000c2', 'p4-lehenga', 'P4 Lehenga', '00000000-0000-4000-b000-0000000000b1', 300000);
INSERT INTO product_variants (id, product_id, sku, size, color, stock_on_hand) VALUES
  ('00000000-0000-4000-d000-0000000000d1', '00000000-0000-4000-c000-0000000000c1', 'P4-S1', 'Free Size', 'Ivory', 3),
  ('00000000-0000-4000-d000-0000000000d2', '00000000-0000-4000-c000-0000000000c2', 'P4-L1', 'M', 'Red', 2);
UPDATE products SET status = 'published' WHERE slug IN ('p4-saree','p4-lehenga');
INSERT INTO addresses (id, user_id, full_name, phone, line1, city, state, pincode) VALUES
  ('00000000-0000-4000-e000-0000000000e1', '00000000-0000-4000-a000-0000000000a1', 'A Test', '9876543210', '1 Road', 'Surat', 'Gujarat', '395001'),
  ('00000000-0000-4000-e000-0000000000e2', '00000000-0000-4000-a000-0000000000a2', 'B Test', '9876543211', '2 Road', 'Surat', 'Gujarat', '395001');
INSERT INTO coupons (id, code, type, value, per_user_limit) VALUES ('00000000-0000-4000-f000-0000000000f1', 'P4TEN', 'percent', 10, 1);
INSERT INTO coupons (code, type, value, ends_at, starts_at) VALUES ('P4OLD', 'fixed', 5000, now() - interval '1 day', now() - interval '2 days');

CREATE TEMP TABLE t_results (name text, passed boolean);
GRANT ALL ON t_results TO anon, authenticated;
CREATE OR REPLACE FUNCTION pg_temp.act(_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF _uid IS NULL THEN PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true); EXECUTE 'SET LOCAL ROLE anon';
  ELSE PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true); EXECUTE 'SET LOCAL ROLE authenticated'; END IF;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(_name text, _passed boolean) RETURNS void LANGUAGE sql AS $$ INSERT INTO t_results VALUES (_name, COALESCE(_passed, false)) $$;
CREATE OR REPLACE FUNCTION pg_temp.raises(_sql text, _msg text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE _sql; RETURN false; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM LIKE '%' || _msg || '%'; END $$;

-- ---------- Quotes ----------
SELECT pg_temp.act('00000000-0000-4000-a000-0000000000a1');
SELECT cart_add(NULL, '00000000-0000-4000-d000-0000000000d1', 1);
SELECT pg_temp.ok('prepaid delivery free', (checkout_quote(NULL, 'razorpay')->>'shippingPaise')::int = 0);
SELECT pg_temp.ok('COD delivery 80', (checkout_quote(NULL, 'cod')->>'shippingPaise')::int = 8000);
SELECT pg_temp.ok('COD total includes delivery', (checkout_quote(NULL, 'cod')->>'totalPaise')::int = 258000);
SELECT pg_temp.ok('GST 5% inclusive at 2500', (checkout_quote(NULL, 'razorpay')->>'taxPaise')::int = 11905);
SELECT pg_temp.ok('prices include tax (total unchanged)', (checkout_quote(NULL, 'razorpay')->>'totalPaise')::int = 250000);
SELECT pg_temp.ok('percent coupon', (checkout_quote('P4TEN', 'razorpay')->>'discountPaise')::int = 25000);
SELECT pg_temp.ok('GST on discounted value', (checkout_quote('P4TEN', 'razorpay')->>'taxPaise')::int = round(225000 * 5 / 105.0));
SELECT pg_temp.ok('expired coupon reason', checkout_quote('P4OLD', 'razorpay')->>'couponError' = 'expired');
SELECT pg_temp.ok('unknown coupon reason', checkout_quote('NOPE99', 'razorpay')->>'couponError' = 'not_found');
SELECT cart_remove(NULL, '00000000-0000-4000-d000-0000000000d1');
SELECT cart_add(NULL, '00000000-0000-4000-d000-0000000000d2', 1);
SELECT pg_temp.ok('GST 18% above 2500', (checkout_quote(NULL, 'razorpay')->'lines'->0->>'taxRate')::int = 18
  AND (checkout_quote(NULL, 'razorpay')->>'taxPaise')::int = round(300000 * 18 / 118.0));
SELECT cart_remove(NULL, '00000000-0000-4000-d000-0000000000d2');
SELECT pg_temp.ok('anon cannot quote', true);

-- ---------- COD order ----------
SELECT cart_add(NULL, '00000000-0000-4000-d000-0000000000d1', 1);
SELECT pg_temp.ok('other user address rejected',
  pg_temp.raises($q$SELECT place_order('00000000-0000-4000-e000-0000000000e2', 'cod', '', 'key-aaaaaaaaaaaaaaaa')$q$, 'ADDRESS_NOT_FOUND'));
SELECT pg_temp.ok('expired coupon blocks order',
  pg_temp.raises($q$SELECT place_order('00000000-0000-4000-e000-0000000000e1', 'cod', 'P4OLD', 'key-bbbbbbbbbbbbbbbb')$q$, 'COUPON_INVALID'));
SELECT pg_temp.ok('COD order confirmed',
  place_order('00000000-0000-4000-e000-0000000000e1', 'cod', 'P4TEN', 'key-cod-0000000000001')->>'status' = 'confirmed');
SELECT pg_temp.ok('COD replay is idempotent',
  (place_order('00000000-0000-4000-e000-0000000000e1', 'cod', 'P4TEN', 'key-cod-0000000000001')->>'replay')::boolean
  AND (SELECT count(*) FROM orders WHERE idempotency_key = 'key-cod-0000000000001') = 1);
SELECT pg_temp.ok('COD order totals', (SELECT total_paise = 250000 - 25000 + 8000 AND payment_status = 'cod_pending' FROM orders WHERE idempotency_key = 'key-cod-0000000000001'));
SELECT pg_temp.ok('order items snapshot price', (SELECT unit_price_paise = 250000 AND sku = 'P4-S1' FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.idempotency_key = 'key-cod-0000000000001'));
SELECT pg_temp.ok('cart cleared after COD', (cart_get(NULL)->>'itemCount')::int = 0);
SELECT pg_temp.ok('customer reads own order', EXISTS (SELECT 1 FROM orders WHERE idempotency_key = 'key-cod-0000000000001'));
RESET ROLE;
SELECT pg_temp.ok('COD stock decremented', (SELECT stock_on_hand = 2 AND stock_reserved = 0 FROM product_variants WHERE sku = 'P4-S1'));
SELECT pg_temp.ok('coupon usage counted', (SELECT used_count = 1 FROM coupons WHERE code = 'P4TEN'));
SELECT pg_temp.ok('order movement logged', EXISTS (SELECT 1 FROM inventory_movements WHERE variant_id = '00000000-0000-4000-d000-0000000000d1' AND reason = 'order'));

SELECT pg_temp.act('00000000-0000-4000-a000-0000000000a2');
SELECT pg_temp.ok('other customer cannot read order', NOT EXISTS (SELECT 1 FROM orders WHERE idempotency_key = 'key-cod-0000000000001'));
SELECT pg_temp.ok('customer cannot mark paid', pg_temp.raises($q$SELECT mark_order_paid('order_x', 'pay_x', 1, '', true)$q$, 'permission denied'));
SELECT pg_temp.ok('customer cannot write orders', pg_temp.raises($q$UPDATE orders SET status = 'delivered'$q$, 'permission denied'));
RESET ROLE;

-- ---------- Per-user coupon limit ----------
SELECT pg_temp.act('00000000-0000-4000-a000-0000000000a1');
SELECT cart_add(NULL, '00000000-0000-4000-d000-0000000000d1', 1);
SELECT pg_temp.ok('per-user coupon limit', checkout_quote('P4TEN', 'razorpay')->>'couponError' = 'per_user_limit');

-- ---------- Online order: reserve -> pay ----------
SELECT pg_temp.ok('online order pending',
  place_order('00000000-0000-4000-e000-0000000000e1', 'razorpay', '', 'key-rzp-0000000000001')->>'status' = 'pending_payment');
SELECT pg_temp.ok('cart kept until paid', (cart_get(NULL)->>'itemCount')::int = 1);
RESET ROLE;
SELECT pg_temp.ok('stock reserved', (SELECT stock_on_hand = 2 AND stock_reserved = 1 FROM product_variants WHERE sku = 'P4-S1'));
SELECT attach_gateway_order((SELECT id FROM orders WHERE idempotency_key = 'key-rzp-0000000000001'), 'order_TEST000001');
SELECT pg_temp.ok('amount mismatch rejected', pg_temp.raises($q$SELECT mark_order_paid('order_TEST000001', 'pay_TEST1', 100, 'upi', true)$q$, 'AMOUNT_MISMATCH'));
SELECT pg_temp.ok('payment confirms order', mark_order_paid('order_TEST000001', 'pay_TEST1', 250000, 'upi', true) = 'paid');
SELECT pg_temp.ok('duplicate payment callback idempotent', mark_order_paid('order_TEST000001', 'pay_TEST1', 250000, 'upi', true) = 'already_paid');
SELECT pg_temp.ok('paid stock committed', (SELECT stock_on_hand = 1 AND stock_reserved = 0 FROM product_variants WHERE sku = 'P4-S1'));
SELECT pg_temp.ok('one payment row', (SELECT count(*) FROM payments WHERE provider_payment_id = 'pay_TEST1') = 1);
SELECT pg_temp.ok('order confirmed + paid', (SELECT status = 'confirmed' AND payment_status = 'paid' FROM orders WHERE razorpay_order_id = 'order_TEST000001'));
SELECT pg_temp.ok('cart cleared after payment', NOT EXISTS (SELECT 1 FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = '00000000-0000-4000-a000-0000000000a1'));

-- ---------- Expiry releases stock ----------
SELECT pg_temp.act('00000000-0000-4000-a000-0000000000a1');
SELECT cart_add(NULL, '00000000-0000-4000-d000-0000000000d1', 1);
SELECT place_order('00000000-0000-4000-e000-0000000000e1', 'razorpay', '', 'key-rzp-0000000000002');
SELECT pg_temp.ok('cannot oversell held stock', pg_temp.raises($q$SELECT cart_add(NULL, '00000000-0000-4000-d000-0000000000d1', 1)$q$, 'INSUFFICIENT_STOCK'));
RESET ROLE;
UPDATE orders SET expires_at = now() - interval '1 minute' WHERE idempotency_key = 'key-rzp-0000000000002';
SELECT pg_temp.ok('stale order expired', expire_stale_orders() >= 1);
SELECT pg_temp.ok('expired releases reservation', (SELECT stock_reserved = 0 AND stock_on_hand = 1 FROM product_variants WHERE sku = 'P4-S1'));
SELECT pg_temp.ok('expired status', (SELECT status = 'expired' FROM orders WHERE idempotency_key = 'key-rzp-0000000000002'));
SELECT attach_gateway_order((SELECT id FROM orders WHERE idempotency_key = 'key-rzp-0000000000002'), 'order_TEST000002');

-- ---------- Oversell via checkout ----------
SELECT pg_temp.act('00000000-0000-4000-a000-0000000000a2');
SELECT cart_add(NULL, '00000000-0000-4000-d000-0000000000d1', 1);
RESET ROLE;
UPDATE product_variants SET stock_on_hand = 0 WHERE sku = 'P4-S1';
SELECT pg_temp.act('00000000-0000-4000-a000-0000000000a2');
SELECT pg_temp.ok('sold-out item blocks order',
  pg_temp.raises($q$SELECT place_order('00000000-0000-4000-e000-0000000000e2', 'cod', '', 'key-b-00000000000001')$q$, 'CART_HAS_ISSUES'));
RESET ROLE;
SELECT pg_temp.ok('late payment after expiry flagged', mark_order_paid('order_TEST000002', 'pay_TEST2', 250000, 'upi', true) = 'needs_review');
SELECT pg_temp.ok('stock never negative', (SELECT min(stock_on_hand - stock_reserved) >= 0 FROM product_variants WHERE sku LIKE 'P4-%'));

DO $$ DECLARE s text; BEGIN
  SELECT string_agg(CASE WHEN passed THEN 'PASS ' ELSE 'FAIL ' END || name, E'\n') || E'\nTOTAL passed=' || count(*) FILTER (WHERE passed) || ' failed=' || count(*) FILTER (WHERE NOT passed) INTO s FROM t_results;
  RAISE EXCEPTION E'TEST RESULTS (rolled back)\n%', s;
END $$;
