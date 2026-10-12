CREATE TYPE public.product_status AS ENUM ('draft','published','archived');

CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{1,60}$'),
  name text NOT NULL CHECK (char_length(name) <= 80),
  description text,
  image_url text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{1,60}$'),
  name text NOT NULL CHECK (char_length(name) <= 80),
  description text,
  image_url text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{1,100}$'),
  name text NOT NULL CHECK (char_length(name) <= 140),
  description text,
  fabric text,
  care text,
  category_id uuid NOT NULL REFERENCES public.categories(id),
  price_paise integer NOT NULL CHECK (price_paise > 0),
  compare_at_paise integer CHECK (compare_at_paise IS NULL OR compare_at_paise > price_paise),
  status public.product_status NOT NULL DEFAULT 'draft',
  recommended_rank int NOT NULL DEFAULT 100,
  fts tsvector GENERATED ALWAYS AS (to_tsvector('simple', name || ' ' || coalesce(description,'') || ' ' || coalesce(fabric,''))) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON public.products (category_id) WHERE status = 'published';
CREATE INDEX products_created_idx ON public.products (created_at DESC) WHERE status = 'published';
CREATE INDEX products_fts_idx ON public.products USING gin (fts);
CREATE TRIGGER products_updated_at BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.product_collections (
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  collection_id uuid NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
  PRIMARY KEY (collection_id, product_id)
);
CREATE INDEX product_collections_product_idx ON public.product_collections (product_id);

CREATE TABLE public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt text NOT NULL,
  sort_order int NOT NULL DEFAULT 0
);
CREATE INDEX product_images_product_idx ON public.product_images (product_id, sort_order);

-- Variants carry inventory; available = on_hand - reserved
CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text NOT NULL UNIQUE,
  size text NOT NULL CHECK (char_length(size) <= 20),
  color text NOT NULL CHECK (char_length(color) <= 40),
  color_hex text CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  stock_on_hand integer NOT NULL DEFAULT 0 CHECK (stock_on_hand >= 0),
  stock_reserved integer NOT NULL DEFAULT 0 CHECK (stock_reserved >= 0),
  stock_available integer GENERATED ALWAYS AS (stock_on_hand - stock_reserved) STORED,
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (product_id, size, color)
);
CREATE INDEX product_variants_product_idx ON public.product_variants (product_id);

GRANT SELECT ON public.categories, public.collections, public.products, public.product_collections, public.product_images, public.product_variants TO anon, authenticated;
GRANT ALL ON public.categories, public.collections, public.products, public.product_collections, public.product_images, public.product_variants TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read categories" ON public.categories FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read collections" ON public.collections FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read published products" ON public.products FOR SELECT TO anon, authenticated
  USING (status = 'published' OR public.has_role(auth.uid(),'catalog_manager') OR public.has_role(auth.uid(),'super_admin'));
CREATE POLICY "Public read product collections" ON public.product_collections FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id));
CREATE POLICY "Public read product images" ON public.product_images FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id));
CREATE POLICY "Public read active variants" ON public.product_variants FOR SELECT TO anon, authenticated
  USING (is_active AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id));

-- Listing RPC (invoker: RLS applies)
CREATE OR REPLACE FUNCTION public.catalog_list(
  p_category text DEFAULT NULL, p_collection text DEFAULT NULL, p_q text DEFAULT NULL,
  p_sizes text[] DEFAULT NULL, p_colors text[] DEFAULT NULL,
  p_min integer DEFAULT NULL, p_max integer DEFAULT NULL, p_in_stock boolean DEFAULT false,
  p_sort text DEFAULT 'recommended', p_limit integer DEFAULT 24, p_offset integer DEFAULT 0)
RETURNS TABLE (id uuid, slug text, name text, price_paise integer, compare_at_paise integer, created_at timestamptz,
  image_url text, image_alt text, hover_image_url text, colors jsonb, sizes text[], in_stock boolean, total_count bigint)
LANGUAGE sql STABLE SET search_path = public AS $$
  WITH base AS (
    SELECT p.* FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE p.status = 'published'
      AND (p_category IS NULL OR c.slug = p_category)
      AND (p_collection IS NULL OR EXISTS (SELECT 1 FROM product_collections pc JOIN collections co ON co.id = pc.collection_id WHERE pc.product_id = p.id AND co.slug = p_collection))
      AND (p_q IS NULL OR p.fts @@ websearch_to_tsquery('simple', p_q) OR p.name ILIKE '%' || p_q || '%')
      AND (p_min IS NULL OR p.price_paise >= p_min)
      AND (p_max IS NULL OR p.price_paise <= p_max)
      AND (p_sizes IS NULL OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.size = ANY(p_sizes) AND (NOT p_in_stock OR v.stock_available > 0)))
      AND (p_colors IS NULL OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.color = ANY(p_colors) AND (NOT p_in_stock OR v.stock_available > 0)))
      AND (NOT p_in_stock OR EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active AND v.stock_available > 0))
  )
  SELECT b.id, b.slug, b.name, b.price_paise, b.compare_at_paise, b.created_at,
    (SELECT i.url FROM product_images i WHERE i.product_id = b.id ORDER BY i.sort_order LIMIT 1),
    (SELECT i.alt FROM product_images i WHERE i.product_id = b.id ORDER BY i.sort_order LIMIT 1),
    (SELECT i.url FROM product_images i WHERE i.product_id = b.id ORDER BY i.sort_order OFFSET 1 LIMIT 1),
    COALESCE((SELECT jsonb_agg(DISTINCT jsonb_build_object('name', v.color, 'hex', v.color_hex)) FROM product_variants v WHERE v.product_id = b.id AND v.is_active), '[]'::jsonb),
    COALESCE((SELECT array_agg(DISTINCT v.size) FROM product_variants v WHERE v.product_id = b.id AND v.is_active), '{}'),
    EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = b.id AND v.is_active AND v.stock_available > 0),
    count(*) OVER ()
  FROM base b
  ORDER BY
    CASE WHEN p_sort = 'price_asc' THEN b.price_paise END ASC,
    CASE WHEN p_sort = 'price_desc' THEN b.price_paise END DESC,
    CASE WHEN p_sort = 'newest' THEN b.created_at END DESC,
    b.recommended_rank ASC, b.created_at DESC, b.id
  LIMIT LEAST(GREATEST(p_limit,1),48) OFFSET GREATEST(p_offset,0);
$$;
GRANT EXECUTE ON FUNCTION public.catalog_list(text,text,text,text[],text[],integer,integer,boolean,text,integer,integer) TO anon, authenticated;

-- Wishlist
CREATE TABLE public.wishlist_items (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
GRANT SELECT, INSERT, DELETE ON public.wishlist_items TO authenticated;
GRANT ALL ON public.wishlist_items TO service_role;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own wishlist read" ON public.wishlist_items FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Own wishlist add" ON public.wishlist_items FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own wishlist remove" ON public.wishlist_items FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Addresses (India)
CREATE TABLE public.addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 100),
  phone text NOT NULL CHECK (phone ~ '^[6-9][0-9]{9}$'),
  line1 text NOT NULL CHECK (char_length(line1) BETWEEN 1 AND 200),
  line2 text CHECK (line2 IS NULL OR char_length(line2) <= 200),
  city text NOT NULL CHECK (char_length(city) BETWEEN 1 AND 80),
  state text NOT NULL CHECK (char_length(state) BETWEEN 1 AND 80),
  pincode text NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX addresses_user_idx ON public.addresses (user_id);
CREATE UNIQUE INDEX addresses_one_default ON public.addresses (user_id) WHERE is_default;
CREATE TRIGGER addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
GRANT SELECT, INSERT, UPDATE, DELETE ON public.addresses TO authenticated;
GRANT ALL ON public.addresses TO service_role;
ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own addresses" ON public.addresses FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Newsletter (written only by server)
CREATE TABLE public.newsletter_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  normalized_email text NOT NULL UNIQUE,
  consent_text text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at timestamptz
);
GRANT ALL ON public.newsletter_subscriptions TO service_role;
ALTER TABLE public.newsletter_subscriptions ENABLE ROW LEVEL SECURITY;