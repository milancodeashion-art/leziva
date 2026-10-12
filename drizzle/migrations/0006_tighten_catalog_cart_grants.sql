REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.product_variants FROM anon, authenticated;
GRANT INSERT (product_id, sku, size, color, color_hex, price_paise, compare_at_paise, weight_grams, length_mm, width_mm, height_mm, image_id, low_stock_threshold, is_active) ON public.product_variants TO authenticated;
GRANT UPDATE (sku, size, color, color_hex, price_paise, compare_at_paise, weight_grams, length_mm, width_mm, height_mm, image_id, low_stock_threshold, is_active) ON public.product_variants TO authenticated;
REVOKE ALL ON public.carts, public.cart_items FROM anon, authenticated;
REVOKE ALL ON public.inventory_movements FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.inventory_movements FROM authenticated;
REVOKE DELETE, TRUNCATE ON public.products FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.products, public.categories, public.collections, public.product_images, public.product_collections FROM anon;