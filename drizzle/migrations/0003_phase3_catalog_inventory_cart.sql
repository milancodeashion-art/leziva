-- ===== Helpers =====
CREATE OR REPLACE FUNCTION public.is_catalog_admin(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('catalog_manager','super_admin'))
$$;

-- ===== Categories / collections =====
ALTER TABLE public.categories
  ADD COLUMN parent_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  ADD COLUMN is_published boolean NOT NULL DEFAULT true,
  ADD CONSTRAINT categories_parent_not_self CHECK (parent_id IS NULL OR parent_id <> id);
CREATE INDEX categories_parent_idx ON public.categories (parent_id) WHERE parent_id IS NOT NULL;
ALTER TABLE public.collections ADD COLUMN is_published boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.categories_prevent_cycle()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND EXISTS (
    WITH RECURSIVE up AS (
      SELECT id, parent_id, 1 AS depth FROM categories WHERE id = NEW.parent_id
      UNION ALL
      SELECT c.id, c.parent_id, up.depth + 1 FROM categories c JOIN up ON c.id = up.parent_id WHERE up.depth < 20
    ) SELECT 1 FROM up WHERE id = NEW.id
  ) THEN RAISE EXCEPTION 'CATEGORY_CYCLE' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER categories_no_cycle BEFORE INSERT OR UPDATE OF parent_id ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.categories_prevent_cycle();

-- ===== Products =====
ALTER TABLE public.products
  ADD COLUMN short_description text CHECK (char_length(short_description) <= 300),
  ADD COLUMN is_featured boolean NOT NULL DEFAULT false,
  ADD COLUMN is_new_arrival boolean NOT NULL DEFAULT false,
  ADD COLUMN seo_title text CHECK (char_length(seo_title) <= 70),
  ADD COLUMN seo_description text CHECK (char_length(seo_description) <= 170),
  ADD COLUMN published_at timestamptz;
UPDATE public.products SET published_at = created_at WHERE status = 'published' AND published_at IS NULL;
CREATE INDEX products_status_idx ON public.products (status);
CREATE INDEX products_published_at_idx ON public.products (published_at DESC, id) WHERE status = 'published';
CREATE INDEX products_recommended_idx ON public.products (recommended_rank, created_at DESC, id) WHERE status = 'published';
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
CREATE INDEX products_name_trgm_idx ON public.products USING gin (name extensions.gin_trgm_ops);

CREATE OR REPLACE FUNCTION public.products_publish_guard()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'published') THEN
    IF TG_OP = 'UPDATE' AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = NEW.id AND v.is_active) THEN
      RAISE EXCEPTION 'PUBLISH_REQUIRES_VARIANT' USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'INSERT' THEN RAISE EXCEPTION 'PUBLISH_REQUIRES_VARIANT' USING ERRCODE = '23514'; END IF;
    NEW.published_at := COALESCE(NEW.published_at, now());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER products_publish_guard BEFORE INSERT OR UPDATE OF status ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.products_publish_guard();

-- ===== Media =====
ALTER TABLE public.product_images
  ADD COLUMN is_primary boolean NOT NULL DEFAULT false,
  ADD COLUMN media_type text NOT NULL DEFAULT 'image' CHECK (media_type IN ('image','video')),
  ADD COLUMN storage_key text CHECK (char_length(storage_key) <= 300);
UPDATE public.product_images i SET is_primary = true
  WHERE i.id = (SELECT j.id FROM public.product_images j WHERE j.product_id = i.product_id ORDER BY j.sort_order, j.id LIMIT 1);
CREATE UNIQUE INDEX product_images_one_primary ON public.product_images (product_id) WHERE is_primary;

-- ===== Variants =====
ALTER TABLE public.product_variants
  ADD COLUMN price_paise integer CHECK (price_paise IS NULL OR price_paise > 0),
  ADD COLUMN compare_at_paise integer,
  ADD COLUMN weight_grams integer CHECK (weight_grams IS NULL OR weight_grams BETWEEN 1 AND 50000),
  ADD COLUMN length_mm integer CHECK (length_mm IS NULL OR length_mm > 0),
  ADD COLUMN width_mm integer CHECK (width_mm IS NULL OR width_mm > 0),
  ADD COLUMN height_mm integer CHECK (height_mm IS NULL OR height_mm > 0),
  ADD COLUMN image_id uuid REFERENCES public.product_images(id) ON DELETE SET NULL,
  ADD COLUMN low_stock_threshold integer NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 0),
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT variants_compare_gt_price CHECK (compare_at_paise IS NULL OR (price_paise IS NOT NULL AND compare_at_paise > price_paise)),
  ADD CONSTRAINT variants_reserved_le_on_hand CHECK (stock_reserved <= stock_on_hand),
  ADD CONSTRAINT variants_sku_format CHECK (sku ~ '^[A-Za-z0-9._-]{2,40}$') NOT VALID;
ALTER TABLE public.product_images ADD COLUMN variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL;
CREATE INDEX product_variants_available_idx ON public.product_variants (product_id) WHERE is_active AND stock_available > 0;
CREATE INDEX product_variants_size_color_idx ON public.product_variants (size, color) WHERE is_active;
CREATE TRIGGER product_variants_updated_at BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ===== Inventory movements =====
CREATE TYPE public.inventory_reason AS ENUM ('initial','restock','correction','damage','return','order','order_cancel');
CREATE TABLE public.inventory_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  delta integer NOT NULL CHECK (delta <> 0),
  reason public.inventory_reason NOT NULL,
  note text CHECK (char_length(note) <= 300),
  actor_id uuid,
  stock_after integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_movements_variant_idx ON public.inventory_movements (variant_id, created_at DESC);
GRANT SELECT ON public.inventory_movements TO authenticated;
GRANT ALL ON public.inventory_movements TO service_role;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read inventory movements" ON public.inventory_movements FOR SELECT TO authenticated
  USING (public.is_catalog_admin(auth.uid()) OR public.has_role(auth.uid(),'order_manager'));

CREATE OR REPLACE FUNCTION public.adjust_inventory(_variant uuid, _delta integer, _reason public.inventory_reason, _note text DEFAULT NULL, _request_id text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
  IF NOT public.is_catalog_admin(auth.uid()) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF _delta IS NULL OR _delta = 0 OR abs(_delta) > 100000 THEN RAISE EXCEPTION 'INVALID_DELTA' USING ERRCODE = '22023'; END IF;
  IF _reason IN ('order','order_cancel') THEN RAISE EXCEPTION 'RESERVED_REASON' USING ERRCODE = '22023'; END IF;
  UPDATE product_variants SET stock_on_hand = stock_on_hand + _delta
    WHERE id = _variant AND stock_on_hand + _delta >= stock_reserved
    RETURNING stock_on_hand INTO n;
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM product_variants WHERE id = _variant) THEN RAISE EXCEPTION 'INSUFFICIENT_STOCK' USING ERRCODE = '23514'; END IF;
    RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  INSERT INTO inventory_movements (variant_id, delta, reason, note, actor_id, stock_after) VALUES (_variant, _delta, _reason, left(_note,300), auth.uid(), n);
  PERFORM public.write_audit(auth.uid(), 'inventory.adjust', 'variant', _variant::text, _request_id, jsonb_build_object('delta', _delta, 'reason', _reason, 'stock_after', n));
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.adjust_inventory(uuid, integer, public.inventory_reason, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.adjust_inventory(uuid, integer, public.inventory_reason, text, text) TO authenticated;

-- ===== Catalog write access (catalog_manager / super_admin), audited =====
GRANT INSERT, UPDATE ON public.products TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories, public.collections, public.product_images TO authenticated;
GRANT INSERT, DELETE ON public.product_collections TO authenticated;
GRANT INSERT (product_id, sku, size, color, color_hex, price_paise, compare_at_paise, weight_grams, length_mm, width_mm, height_mm, image_id, low_stock_threshold, is_active) ON public.product_variants TO authenticated;
GRANT UPDATE (sku, size, color, color_hex, price_paise, compare_at_paise, weight_grams, length_mm, width_mm, height_mm, image_id, low_stock_threshold, is_active) ON public.product_variants TO authenticated;

CREATE POLICY "Catalog admins insert products" ON public.products FOR INSERT TO authenticated WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins update products" ON public.products FOR UPDATE TO authenticated USING (public.is_catalog_admin(auth.uid())) WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins write categories" ON public.categories FOR ALL TO authenticated USING (public.is_catalog_admin(auth.uid())) WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins write collections" ON public.collections FOR ALL TO authenticated USING (public.is_catalog_admin(auth.uid())) WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins write images" ON public.product_images FOR ALL TO authenticated USING (public.is_catalog_admin(auth.uid())) WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins write product collections" ON public.product_collections FOR ALL TO authenticated USING (public.is_catalog_admin(auth.uid())) WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins insert variants" ON public.product_variants FOR INSERT TO authenticated WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins update variants" ON public.product_variants FOR UPDATE TO authenticated USING (public.is_catalog_admin(auth.uid())) WITH CHECK (public.is_catalog_admin(auth.uid()));
CREATE POLICY "Catalog admins read all variants" ON public.product_variants FOR SELECT TO authenticated USING (public.is_catalog_admin(auth.uid()));

DROP POLICY "Public read categories" ON public.categories;
CREATE POLICY "Public read categories" ON public.categories FOR SELECT TO anon, authenticated USING (is_published OR public.is_catalog_admin(auth.uid()));
DROP POLICY "Public read collections" ON public.collections;
CREATE POLICY "Public read collections" ON public.collections FOR SELECT TO anon, authenticated USING (is_published OR public.is_catalog_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.audit_catalog_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE rid text := COALESCE((CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END)->>'id', '');
BEGIN
  IF auth.uid() IS NOT NULL THEN
    PERFORM public.write_audit(auth.uid(), 'catalog.' || TG_TABLE_NAME || '.' || lower(TG_OP), TG_TABLE_NAME, rid, NULL,
      CASE WHEN TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'products' THEN jsonb_build_object('status_from', OLD.status, 'status_to', NEW.status) ELSE '{}'::jsonb END);
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
REVOKE EXECUTE ON FUNCTION public.audit_catalog_change() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER audit_products AFTER INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.audit_catalog_change();
CREATE TRIGGER audit_variants AFTER INSERT OR UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.audit_catalog_change();
CREATE TRIGGER audit_categories AFTER INSERT OR UPDATE OR DELETE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.audit_catalog_change();
CREATE TRIGGER audit_collections AFTER INSERT OR UPDATE OR DELETE ON public.collections FOR EACH ROW EXECUTE FUNCTION public.audit_catalog_change();

-- ===== Listing RPC v2 (adds featured filter, name sort, SKU search, safe ILIKE) =====
DROP FUNCTION public.catalog_list(text,text,text,text[],text[],integer,integer,boolean,text,integer,integer);
CREATE FUNCTION public.catalog_list(
  p_category text DEFAULT NULL, p_collection text DEFAULT NULL, p_q text DEFAULT NULL,
  p_sizes text[] DEFAULT NULL, p_colors text[] DEFAULT NULL,
  p_min integer DEFAULT NULL, p_max integer DEFAULT NULL, p_in_stock boolean DEFAULT false,
  p_sort text DEFAULT 'recommended', p_limit integer DEFAULT 24, p_offset integer DEFAULT 0,
  p_featured boolean DEFAULT NULL)
RETURNS TABLE (id uuid, slug text, name text, price_paise integer, compare_at_paise integer, created_at timestamptz,
  image_url text, image_alt text, hover_image_url text, colors jsonb, sizes text[], in_stock boolean,
  is_new_arrival boolean, is_featured boolean, total_count bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH q AS (
    SELECT NULLIF(left(btrim(p_q), 100), '') AS term,
      '%' || replace(replace(replace(left(btrim(COALESCE(p_q,'')),100), '\', '\\'), '%', '\%'), '_', '\_') || '%' AS pat
  ), base AS (
    SELECT p.* FROM products p
    JOIN categories c ON c.id = p.category_id AND c.is_published, q
    WHERE p.status = 'published'
      AND (p_category IS NULL OR c.slug = p_category)
      AND (p_collection IS NULL OR EXISTS (SELECT 1 FROM product_collections pc JOIN collections co ON co.id = pc.collection_id WHERE pc.product_id = p.id AND co.slug = p_collection AND co.is_published))
      AND (q.term IS NULL OR p.fts @@ websearch_to_tsquery('simple', q.term) OR p.name ILIKE q.pat
           OR c.name ILIKE q.pat OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.sku ILIKE q.pat))
      AND (p_min IS NULL OR p.price_paise >= p_min)
      AND (p_max IS NULL OR p.price_paise <= p_max)
      AND (p_featured IS NULL OR p.is_featured = p_featured)
      AND (p_sizes IS NULL OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.size = ANY(p_sizes) AND (NOT p_in_stock OR v.stock_available > 0)))
      AND (p_colors IS NULL OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.color = ANY(p_colors) AND (NOT p_in_stock OR v.stock_available > 0)))
      AND (NOT p_in_stock OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.stock_available > 0))
  )
  SELECT b.id, b.slug, b.name, b.price_paise, b.compare_at_paise, b.created_at,
    (SELECT i.url FROM product_images i WHERE i.product_id = b.id ORDER BY i.is_primary DESC, i.sort_order LIMIT 1),
    (SELECT i.alt FROM product_images i WHERE i.product_id = b.id ORDER BY i.is_primary DESC, i.sort_order LIMIT 1),
    (SELECT i.url FROM product_images i WHERE i.product_id = b.id ORDER BY i.is_primary DESC, i.sort_order OFFSET 1 LIMIT 1),
    COALESCE((SELECT jsonb_agg(DISTINCT jsonb_build_object('name', v.color, 'hex', v.color_hex)) FROM product_variants v WHERE v.product_id = b.id AND v.is_active), '[]'::jsonb),
    COALESCE((SELECT array_agg(DISTINCT v.size) FROM product_variants v WHERE v.product_id = b.id AND v.is_active), '{}'),
    EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = b.id AND v.is_active AND v.stock_available > 0),
    b.is_new_arrival, b.is_featured,
    count(*) OVER ()
  FROM base b
  ORDER BY
    CASE WHEN p_sort = 'price_asc' THEN b.price_paise END ASC,
    CASE WHEN p_sort = 'price_desc' THEN b.price_paise END DESC,
    CASE WHEN p_sort = 'newest' THEN COALESCE(b.published_at, b.created_at) END DESC,
    CASE WHEN p_sort = 'name' THEN lower(b.name) END ASC,
    b.recommended_rank ASC, b.created_at DESC, b.id
  LIMIT LEAST(GREATEST(p_limit,1),48) OFFSET LEAST(GREATEST(p_offset,0), 10000);
$$;
GRANT EXECUTE ON FUNCTION public.catalog_list(text,text,text,text[],text[],integer,integer,boolean,text,integer,integer,boolean) TO anon, authenticated;

-- ===== Persistent carts =====
CREATE TYPE public.cart_status AS ENUM ('active','merged','converted','abandoned');
CREATE TABLE public.carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  guest_token_hash text,
  status public.cart_status NOT NULL DEFAULT 'active',
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT carts_one_owner CHECK ((user_id IS NULL) <> (guest_token_hash IS NULL)),
  CONSTRAINT carts_guest_expiry CHECK (user_id IS NOT NULL OR expires_at IS NOT NULL)
);
CREATE UNIQUE INDEX carts_user_active_uidx ON public.carts (user_id) WHERE status = 'active' AND user_id IS NOT NULL;
CREATE UNIQUE INDEX carts_guest_uidx ON public.carts (guest_token_hash) WHERE guest_token_hash IS NOT NULL;
CREATE INDEX carts_guest_expiry_idx ON public.carts (expires_at) WHERE user_id IS NULL;
CREATE TABLE public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10),
  unit_price_seen_paise integer NOT NULL CHECK (unit_price_seen_paise > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, variant_id)
);
CREATE INDEX cart_items_variant_idx ON public.cart_items (variant_id);
GRANT ALL ON public.carts, public.cart_items TO service_role;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
-- No direct client policies: carts are reached only through the cart_* functions below,
-- which derive ownership from auth.uid() or a hashed opaque guest token.

CREATE OR REPLACE FUNCTION public._cart_find(_guest_token text, _create boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); cid uuid; h text;
BEGIN
  IF uid IS NOT NULL THEN
    SELECT id INTO cid FROM carts WHERE user_id = uid AND status = 'active';
    IF cid IS NULL AND _create THEN
      INSERT INTO carts (user_id) VALUES (uid)
        ON CONFLICT (user_id) WHERE status = 'active' AND user_id IS NOT NULL DO NOTHING RETURNING id INTO cid;
      IF cid IS NULL THEN SELECT id INTO cid FROM carts WHERE user_id = uid AND status = 'active'; END IF;
    END IF;
    RETURN cid;
  END IF;
  IF _guest_token IS NULL OR _guest_token !~ '^[A-Za-z0-9_-]{43}$' THEN
    IF _create THEN RAISE EXCEPTION 'GUEST_TOKEN_REQUIRED' USING ERRCODE = '22023'; END IF;
    RETURN NULL;
  END IF;
  h := encode(sha256(convert_to(_guest_token, 'UTF8')), 'hex');
  SELECT id INTO cid FROM carts WHERE guest_token_hash = h AND status = 'active' AND expires_at > now();
  IF cid IS NULL AND _create THEN
    DELETE FROM carts WHERE guest_token_hash = h;
    INSERT INTO carts (guest_token_hash, expires_at) VALUES (h, now() + interval '30 days') RETURNING id INTO cid;
  ELSIF cid IS NOT NULL THEN
    UPDATE carts SET expires_at = now() + interval '30 days' WHERE id = cid AND expires_at < now() + interval '29 days';
  END IF;
  IF random() < 0.02 THEN
    DELETE FROM carts WHERE user_id IS NULL AND (expires_at < now() - interval '1 day' OR (status = 'merged' AND updated_at < now() - interval '1 day'));
  END IF;
  RETURN cid;
END $$;

CREATE OR REPLACE FUNCTION public._cart_summary(_cart uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH l AS (
    SELECT ci.created_at, ci.variant_id, ci.quantity, ci.unit_price_seen_paise,
      v.sku, v.size, v.color, p.slug, p.name,
      COALESCE(v.price_paise, p.price_paise) AS price,
      CASE WHEN v.price_paise IS NOT NULL THEN v.compare_at_paise ELSE p.compare_at_paise END AS compare_at,
      (p.status = 'published' AND v.is_active) AS purchasable,
      GREATEST(COALESCE(v.stock_available, 0), 0) AS available,
      COALESCE((SELECT i.url FROM product_images i WHERE i.id = v.image_id),
               (SELECT i.url FROM product_images i WHERE i.product_id = p.id ORDER BY i.is_primary DESC, i.sort_order LIMIT 1)) AS image_url,
      COALESCE((SELECT i.alt FROM product_images i WHERE i.product_id = p.id ORDER BY i.is_primary DESC, i.sort_order LIMIT 1), p.name) AS image_alt
    FROM cart_items ci JOIN product_variants v ON v.id = ci.variant_id JOIN products p ON p.id = v.product_id
    WHERE ci.cart_id = _cart
  ), x AS (
    SELECT l.*,
      CASE WHEN NOT purchasable THEN 0 ELSE LEAST(quantity, available) END AS qty,
      CASE WHEN NOT purchasable THEN 'unavailable' WHEN available = 0 THEN 'out_of_stock' WHEN quantity > available THEN 'insufficient_stock' END AS issue
    FROM l
  )
  SELECT jsonb_build_object(
    'lines', COALESCE(jsonb_agg(jsonb_build_object(
      'variantId', variant_id, 'sku', sku, 'productSlug', slug, 'name', name, 'size', size, 'color', color,
      'unitPricePaise', price, 'compareAtPaise', compare_at,
      'priceChanged', price <> unit_price_seen_paise, 'previousUnitPricePaise', CASE WHEN price <> unit_price_seen_paise THEN unit_price_seen_paise END,
      'requestedQty', quantity, 'qty', qty, 'available', CASE WHEN purchasable THEN available ELSE 0 END,
      'lineTotalPaise', price * qty, 'issue', issue, 'imageUrl', image_url, 'imageAlt', image_alt
    ) ORDER BY created_at, variant_id), '[]'::jsonb),
    'subtotalPaise', COALESCE(sum(price * qty), 0),
    'itemCount', COALESCE(sum(quantity), 0),
    'hasIssues', COALESCE(bool_or(issue IS NOT NULL), false),
    'currency', 'INR'
  ) FROM x;
$$;
REVOKE EXECUTE ON FUNCTION public._cart_find(text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public._cart_summary(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.cart_get(_guest_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN RETURN public._cart_summary(public._cart_find(_guest_token, false)); END $$;

CREATE OR REPLACE FUNCTION public.cart_add(_guest_token text, _variant uuid, _qty integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid; cur integer; newq integer; price integer; avail integer;
BEGIN
  IF _qty IS NULL OR _qty < 1 OR _qty > 10 THEN RAISE EXCEPTION 'INVALID_QUANTITY' USING ERRCODE = '22023'; END IF;
  SELECT COALESCE(v.price_paise, p.price_paise) INTO price
    FROM product_variants v JOIN products p ON p.id = v.product_id
    WHERE v.id = _variant AND v.is_active AND p.status = 'published';
  IF price IS NULL THEN RAISE EXCEPTION 'VARIANT_UNAVAILABLE' USING ERRCODE = 'P0002'; END IF;
  cid := public._cart_find(_guest_token, true);
  PERFORM 1 FROM carts WHERE id = cid FOR UPDATE;
  SELECT quantity INTO cur FROM cart_items WHERE cart_id = cid AND variant_id = _variant;
  newq := COALESCE(cur, 0) + _qty;
  IF newq > 10 THEN RAISE EXCEPTION 'MAX_QUANTITY' USING ERRCODE = '22023'; END IF;
  SELECT GREATEST(stock_available, 0) INTO avail FROM product_variants WHERE id = _variant;
  IF newq > avail THEN RAISE EXCEPTION 'INSUFFICIENT_STOCK' USING ERRCODE = '23514', DETAIL = avail::text; END IF;
  IF cur IS NULL AND (SELECT count(*) FROM cart_items WHERE cart_id = cid) >= 30 THEN RAISE EXCEPTION 'CART_FULL' USING ERRCODE = '22023'; END IF;
  INSERT INTO cart_items (cart_id, variant_id, quantity, unit_price_seen_paise) VALUES (cid, _variant, newq, price)
    ON CONFLICT (cart_id, variant_id) DO UPDATE SET quantity = EXCLUDED.quantity, unit_price_seen_paise = EXCLUDED.unit_price_seen_paise, updated_at = now();
  UPDATE carts SET updated_at = now() WHERE id = cid;
  RETURN public._cart_summary(cid);
END $$;

CREATE OR REPLACE FUNCTION public.cart_set_quantity(_guest_token text, _variant uuid, _qty integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid; cur integer; avail integer; price integer;
BEGIN
  IF _qty IS NULL OR _qty < 1 OR _qty > 10 THEN RAISE EXCEPTION 'INVALID_QUANTITY' USING ERRCODE = '22023'; END IF;
  cid := public._cart_find(_guest_token, false);
  IF cid IS NULL THEN RAISE EXCEPTION 'LINE_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  PERFORM 1 FROM carts WHERE id = cid FOR UPDATE;
  SELECT quantity INTO cur FROM cart_items WHERE cart_id = cid AND variant_id = _variant;
  IF cur IS NULL THEN RAISE EXCEPTION 'LINE_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;
  SELECT GREATEST(v.stock_available, 0), COALESCE(v.price_paise, p.price_paise) INTO avail, price
    FROM product_variants v JOIN products p ON p.id = v.product_id
    WHERE v.id = _variant AND v.is_active AND p.status = 'published';
  IF price IS NULL THEN RAISE EXCEPTION 'VARIANT_UNAVAILABLE' USING ERRCODE = 'P0002'; END IF;
  IF _qty > cur AND _qty > avail THEN RAISE EXCEPTION 'INSUFFICIENT_STOCK' USING ERRCODE = '23514', DETAIL = avail::text; END IF;
  UPDATE cart_items SET quantity = _qty, unit_price_seen_paise = price, updated_at = now() WHERE cart_id = cid AND variant_id = _variant;
  UPDATE carts SET updated_at = now() WHERE id = cid;
  RETURN public._cart_summary(cid);
END $$;

CREATE OR REPLACE FUNCTION public.cart_remove(_guest_token text, _variant uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid;
BEGIN
  cid := public._cart_find(_guest_token, false);
  IF cid IS NOT NULL THEN DELETE FROM cart_items WHERE cart_id = cid AND variant_id = _variant; UPDATE carts SET updated_at = now() WHERE id = cid; END IF;
  RETURN public._cart_summary(cid);
END $$;

CREATE OR REPLACE FUNCTION public.cart_clear(_guest_token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cid uuid;
BEGIN
  cid := public._cart_find(_guest_token, false);
  IF cid IS NOT NULL THEN DELETE FROM cart_items WHERE cart_id = cid; UPDATE carts SET updated_at = now() WHERE id = cid; END IF;
  RETURN public._cart_summary(cid);
END $$;

CREATE OR REPLACE FUNCTION public.cart_merge_guest(_guest_token text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); gid uuid; cid uuid; r record; cur integer; target integer; merged integer := 0; skipped integer := 0;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'UNAUTHORIZED' USING ERRCODE = '42501'; END IF;
  IF _guest_token IS NULL OR _guest_token !~ '^[A-Za-z0-9_-]{43}$' THEN
    RETURN jsonb_build_object('cart', public._cart_summary(public._cart_find(NULL, false)), 'merged', 0, 'skipped', 0);
  END IF;
  SELECT id INTO gid FROM carts WHERE guest_token_hash = encode(sha256(convert_to(_guest_token, 'UTF8')), 'hex') AND status = 'active' AND expires_at > now() FOR UPDATE;
  IF gid IS NULL THEN
    RETURN jsonb_build_object('cart', public._cart_summary(public._cart_find(NULL, false)), 'merged', 0, 'skipped', 0);
  END IF;
  cid := public._cart_find(NULL, true);
  PERFORM 1 FROM carts WHERE id = cid FOR UPDATE;
  FOR r IN
    SELECT gi.variant_id, gi.quantity, COALESCE(v.price_paise, p.price_paise) AS price,
      (p.status = 'published' AND v.is_active) AS ok, GREATEST(v.stock_available, 0) AS avail
    FROM cart_items gi JOIN product_variants v ON v.id = gi.variant_id JOIN products p ON p.id = v.product_id
    WHERE gi.cart_id = gid ORDER BY gi.created_at
  LOOP
    SELECT quantity INTO cur FROM cart_items WHERE cart_id = cid AND variant_id = r.variant_id;
    target := LEAST(COALESCE(cur, 0) + r.quantity, 10, r.avail);
    IF NOT r.ok OR target < 1 OR (cur IS NULL AND (SELECT count(*) FROM cart_items WHERE cart_id = cid) >= 30) THEN
      skipped := skipped + 1; CONTINUE;
    END IF;
    IF cur IS NOT NULL AND target <= cur THEN skipped := skipped + 1; CONTINUE; END IF;
    INSERT INTO cart_items (cart_id, variant_id, quantity, unit_price_seen_paise) VALUES (cid, r.variant_id, target, r.price)
      ON CONFLICT (cart_id, variant_id) DO UPDATE SET quantity = EXCLUDED.quantity, unit_price_seen_paise = EXCLUDED.unit_price_seen_paise, updated_at = now();
    merged := merged + 1;
  END LOOP;
  UPDATE carts SET status = 'merged', updated_at = now() WHERE id = gid;
  UPDATE carts SET updated_at = now() WHERE id = cid;
  RETURN jsonb_build_object('cart', public._cart_summary(cid), 'merged', merged, 'skipped', skipped);
END $$;

REVOKE EXECUTE ON FUNCTION public.cart_get(text), public.cart_add(text, uuid, integer), public.cart_set_quantity(text, uuid, integer),
  public.cart_remove(text, uuid), public.cart_clear(text), public.cart_merge_guest(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cart_get(text), public.cart_add(text, uuid, integer), public.cart_set_quantity(text, uuid, integer),
  public.cart_remove(text, uuid), public.cart_clear(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cart_merge_guest(text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.cart_merge_guest(text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_catalog_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_catalog_admin(uuid) TO authenticated;