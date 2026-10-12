-- Phase 3 database tests. Runs in one transaction and always ends by raising an
-- exception that lists PASS/FAIL results, so every fixture is rolled back.
-- Run with a privileged connection (e.g. the Cloud SQL runner).
BEGIN;

-- Fixtures (as the migration owner)
INSERT INTO auth.users (id, email, raw_user_meta_data, email_confirmed_at)
VALUES ('00000000-0000-4000-a000-000000000001', 'p3-a@test.invalid', '{}', now()),
       ('00000000-0000-4000-a000-000000000002', 'p3-b@test.invalid', '{}', now()),
       ('00000000-0000-4000-a000-000000000003', 'p3-admin@test.invalid', '{}', now());
INSERT INTO public.user_roles (user_id, role) VALUES ('00000000-0000-4000-a000-000000000003', 'catalog_manager');
INSERT INTO public.categories (id, slug, name) VALUES ('00000000-0000-4000-b000-000000000001', 'p3-test-cat', 'P3 Test');

CREATE TEMP TABLE t_results (name text, passed boolean);
GRANT ALL ON t_results TO anon, authenticated;

CREATE OR REPLACE FUNCTION pg_temp.act(_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF _uid IS NULL THEN
    PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
    EXECUTE 'SET LOCAL ROLE anon';
  ELSE
    PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(_name text, _passed boolean) RETURNS void LANGUAGE sql AS
$$ INSERT INTO t_results VALUES (_name, COALESCE(_passed, false)) $$;
CREATE OR REPLACE FUNCTION pg_temp.raises(_sql text, _msg text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE _sql; RETURN false; EXCEPTION WHEN OTHERS THEN RETURN SQLERRM LIKE '%' || _msg || '%'; END $$;

-- ---------- Catalog admin ----------
SELECT pg_temp.act('00000000-0000-4000-a000-000000000003');
INSERT INTO public.products (id, slug, name, category_id, price_paise) VALUES
  ('00000000-0000-4000-c000-000000000001', 'p3-test-saree', 'P3 Test Saree', '00000000-0000-4000-b000-000000000001', 250000);
SELECT pg_temp.ok('admin can create draft product', EXISTS (SELECT 1 FROM products WHERE slug = 'p3-test-saree'));
SELECT pg_temp.ok('publish without variant rejected',
  pg_temp.raises($q$UPDATE products SET status='published' WHERE slug='p3-test-saree'$q$, 'PUBLISH_REQUIRES_VARIANT'));
INSERT INTO public.product_variants (id, product_id, sku, size, color) VALUES
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001', 'P3-SAREE-FS', 'Free Size', 'Ivory'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000001', 'P3-SAREE-FS2', 'Free Size', 'Blue');
SELECT pg_temp.ok('one-size variant allowed', (SELECT count(*) FROM product_variants WHERE product_id = '00000000-0000-4000-c000-000000000001') = 2);
SELECT pg_temp.ok('duplicate SKU rejected',
  pg_temp.raises($q$INSERT INTO product_variants (product_id, sku, size, color) VALUES ('00000000-0000-4000-c000-000000000001','P3-SAREE-FS','S','Red')$q$, 'duplicate key'));
SELECT pg_temp.ok('duplicate slug rejected',
  pg_temp.raises($q$INSERT INTO products (slug, name, category_id, price_paise) VALUES ('p3-test-saree','X','00000000-0000-4000-b000-000000000001',100)$q$, 'duplicate key'));
SELECT pg_temp.ok('non-positive price rejected',
  pg_temp.raises($q$INSERT INTO products (slug, name, category_id, price_paise) VALUES ('p3-neg','X','00000000-0000-4000-b000-000000000001',0)$q$, 'check constraint'));
SELECT pg_temp.ok('compare-at <= price rejected',
  pg_temp.raises($q$UPDATE products SET compare_at_paise = 250000 WHERE slug='p3-test-saree'$q$, 'check constraint'));
SELECT pg_temp.ok('direct stock write blocked',
  pg_temp.raises($q$UPDATE product_variants SET stock_on_hand = 99 WHERE sku='P3-SAREE-FS'$q$, 'permission denied'));
SELECT pg_temp.ok('adjust inventory +3', public.adjust_inventory('00000000-0000-4000-d000-000000000001', 3, 'initial', 'test') = 3);
SELECT pg_temp.ok('negative stock prevented',
  pg_temp.raises($q$SELECT public.adjust_inventory('00000000-0000-4000-d000-000000000001', -4, 'correction')$q$, 'INSUFFICIENT_STOCK'));
SELECT pg_temp.ok('movement logged', (SELECT count(*) FROM inventory_movements WHERE variant_id = '00000000-0000-4000-d000-000000000001') = 1);
UPDATE products SET status = 'published' WHERE slug = 'p3-test-saree';
SELECT pg_temp.ok('publish sets published_at', (SELECT published_at IS NOT NULL FROM products WHERE slug='p3-test-saree'));
SELECT pg_temp.ok('category cycle rejected',
  pg_temp.raises($q$UPDATE categories SET parent_id = id WHERE slug='p3-test-cat'$q$, 'categories_parent_not_self'));
SELECT pg_temp.ok('category with products cannot be deleted',
  pg_temp.raises($q$DELETE FROM categories WHERE slug='p3-test-cat'$q$, 'foreign key'));
SELECT pg_temp.ok('admin action audited', EXISTS (SELECT 1 FROM audit_logs WHERE action = 'inventory.adjust' AND resource_id = '00000000-0000-4000-d000-000000000001'));
RESET ROLE;

-- ---------- Customers cannot write catalog ----------
SELECT pg_temp.act('00000000-0000-4000-a000-000000000001');
SELECT pg_temp.ok('customer cannot adjust inventory',
  pg_temp.raises($q$SELECT public.adjust_inventory('00000000-0000-4000-d000-000000000001', 5, 'restock')$q$, 'FORBIDDEN'));
UPDATE products SET price_paise = 1 WHERE slug = 'p3-test-saree';
RESET ROLE;
SELECT pg_temp.ok('customer price update has no effect', (SELECT price_paise FROM products WHERE slug='p3-test-saree') = 250000);

-- ---------- Listing / search ----------
SELECT pg_temp.act(NULL);
SELECT pg_temp.ok('published product listed', EXISTS (SELECT 1 FROM catalog_list(p_category => 'p3-test-cat') WHERE slug = 'p3-test-saree'));
SELECT pg_temp.ok('search by name', EXISTS (SELECT 1 FROM catalog_list(p_q => 'p3 test saree') WHERE slug = 'p3-test-saree'));
SELECT pg_temp.ok('search by SKU', EXISTS (SELECT 1 FROM catalog_list(p_q => 'P3-SAREE-FS') WHERE slug = 'p3-test-saree'));
SELECT pg_temp.ok('wildcard input is literal', NOT EXISTS (SELECT 1 FROM catalog_list(p_q => '%%%')));
SELECT pg_temp.ok('in-stock filter keeps stocked product', EXISTS (SELECT 1 FROM catalog_list(p_category => 'p3-test-cat', p_in_stock => true)));
SELECT pg_temp.ok('price filter composes', NOT EXISTS (SELECT 1 FROM catalog_list(p_category => 'p3-test-cat', p_max => 100000)));
SELECT pg_temp.ok('limit is capped at 48', (SELECT count(*) FROM catalog_list(p_limit => 1000)) <= 48);
SELECT pg_temp.ok('stable ordering', (SELECT array_agg(id) FROM catalog_list(p_sort => 'price_asc')) = (SELECT array_agg(id) FROM catalog_list(p_sort => 'price_asc')));
RESET ROLE;
UPDATE products SET status = 'draft' WHERE slug = 'p3-test-saree';
SELECT pg_temp.act(NULL);
SELECT pg_temp.ok('draft excluded from listing', NOT EXISTS (SELECT 1 FROM catalog_list(p_q => 'p3 test saree')));
SELECT pg_temp.ok('draft hidden from table reads', NOT EXISTS (SELECT 1 FROM products WHERE slug = 'p3-test-saree'));
SELECT pg_temp.ok('draft variant not addable',
  pg_temp.raises($q$SELECT cart_add('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '00000000-0000-4000-d000-000000000001', 1)$q$, 'VARIANT_UNAVAILABLE'));
RESET ROLE;
UPDATE products SET status = 'published' WHERE slug = 'p3-test-saree';

-- ---------- Guest carts ----------
SELECT pg_temp.act(NULL);
SELECT pg_temp.ok('guest needs token', pg_temp.raises($q$SELECT cart_add(NULL, '00000000-0000-4000-d000-000000000001', 1)$q$, 'GUEST_TOKEN_REQUIRED'));
SELECT pg_temp.ok('guest add', (cart_add('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '00000000-0000-4000-d000-000000000001', 2)->>'itemCount')::int = 2);
SELECT pg_temp.ok('duplicate add merges line', jsonb_array_length(cart_add('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '00000000-0000-4000-d000-000000000001', 1)->'lines') = 1);
SELECT pg_temp.ok('stock limit enforced', pg_temp.raises($q$SELECT cart_add('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '00000000-0000-4000-d000-000000000001', 1)$q$, 'INSUFFICIENT_STOCK'));
SELECT pg_temp.ok('invalid quantity rejected', pg_temp.raises($q$SELECT cart_add('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '00000000-0000-4000-d000-000000000001', 0)$q$, 'INVALID_QUANTITY'));
SELECT pg_temp.ok('out-of-stock variant rejected', pg_temp.raises($q$SELECT cart_add('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '00000000-0000-4000-d000-000000000002', 1)$q$, 'INSUFFICIENT_STOCK'));
SELECT pg_temp.ok('subtotal from server price', (cart_get('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')->>'subtotalPaise')::int = 750000);
SELECT pg_temp.ok('other guest sees empty cart', (cart_get('GuestBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')->>'itemCount')::int = 0);
SELECT pg_temp.ok('set quantity', (cart_set_quantity('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', '00000000-0000-4000-d000-000000000001', 1)->>'itemCount')::int = 1);
SELECT pg_temp.ok('other guest cannot edit line', pg_temp.raises($q$SELECT cart_set_quantity('GuestBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB', '00000000-0000-4000-d000-000000000001', 2)$q$, 'LINE_NOT_FOUND'));
SELECT pg_temp.ok('anon cannot read carts table', pg_temp.raises('SELECT * FROM carts', 'permission denied'));
SELECT pg_temp.ok('anon cannot call merge', pg_temp.raises($q$SELECT cart_merge_guest('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')$q$, 'permission denied'));
RESET ROLE;

-- price change surfaces
UPDATE products SET price_paise = 260000 WHERE slug = 'p3-test-saree';
SELECT pg_temp.act(NULL);
SELECT pg_temp.ok('price change flagged', (cart_get('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')->'lines'->0->>'priceChanged')::boolean
  AND (cart_get('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')->>'subtotalPaise')::int = 260000);
RESET ROLE;

-- ---------- Signed-in carts + merge ----------
SELECT pg_temp.act('00000000-0000-4000-a000-000000000001');
SELECT pg_temp.ok('user add', (cart_add(NULL, '00000000-0000-4000-d000-000000000001', 1)->>'itemCount')::int = 1);
SELECT pg_temp.ok('merge caps at stock', ((cart_merge_guest('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'))->'cart'->>'itemCount')::int = 2);
SELECT pg_temp.ok('merged guest cart retired', (cart_get('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')->>'itemCount')::int = 2);
RESET ROLE;
SELECT pg_temp.act(NULL);
SELECT pg_temp.ok('guest token no longer works after merge', (cart_get('GuestAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')->>'itemCount')::int = 0);
RESET ROLE;
SELECT pg_temp.act('00000000-0000-4000-a000-000000000002');
SELECT pg_temp.ok('other customer cannot see cart', (cart_get(NULL)->>'itemCount')::int = 0);
SELECT pg_temp.ok('other customer cannot remove line', (cart_remove(NULL, '00000000-0000-4000-d000-000000000001')->>'itemCount')::int = 0);
RESET ROLE;
SELECT pg_temp.act('00000000-0000-4000-a000-000000000001');
SELECT pg_temp.ok('line survived other customer', (cart_get(NULL)->>'itemCount')::int = 2);
SELECT pg_temp.ok('remove line', (cart_remove(NULL, '00000000-0000-4000-d000-000000000001')->>'itemCount')::int = 0);
SELECT cart_add(NULL, '00000000-0000-4000-d000-000000000001', 1);
SELECT pg_temp.ok('clear cart', (cart_clear(NULL)->>'itemCount')::int = 0);
-- wishlist
INSERT INTO wishlist_items (user_id, product_id) VALUES ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-c000-000000000001');
SELECT pg_temp.ok('wishlist duplicate rejected', pg_temp.raises($q$INSERT INTO wishlist_items (user_id, product_id) VALUES ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-c000-000000000001')$q$, 'duplicate key'));
SELECT pg_temp.ok('wishlist for another user rejected', pg_temp.raises($q$INSERT INTO wishlist_items (user_id, product_id) VALUES ('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-c000-000000000001')$q$, 'row-level security'));
SELECT pg_temp.ok('wishlist does not touch stock', (SELECT stock_on_hand FROM product_variants WHERE id = '00000000-0000-4000-d000-000000000001') = 3);
RESET ROLE;
SELECT pg_temp.act('00000000-0000-4000-a000-000000000002');
SELECT pg_temp.ok('wishlist isolated', NOT EXISTS (SELECT 1 FROM wishlist_items));
RESET ROLE;
UPDATE products SET status = 'archived' WHERE slug = 'p3-test-saree';
SELECT pg_temp.act('00000000-0000-4000-a000-000000000001');
SELECT pg_temp.ok('archived product hidden from wishlist join', NOT EXISTS (SELECT 1 FROM wishlist_items w JOIN products p ON p.id = w.product_id));
RESET ROLE;

DO $$ DECLARE s text; BEGIN
  SELECT string_agg(CASE WHEN passed THEN 'PASS ' ELSE 'FAIL ' END || name, E'\n') || E'\nTOTAL passed=' || count(*) FILTER (WHERE passed) || ' failed=' || count(*) FILTER (WHERE NOT passed) INTO s FROM t_results;
  RAISE EXCEPTION E'TEST RESULTS (rolled back)\n%', s;
END $$;
