REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.orders, public.order_items, public.order_status_history, public.payments FROM anon, authenticated;
REVOKE ALL ON public.orders, public.order_items, public.order_status_history, public.payments, public.payment_events, public.coupon_redemptions FROM anon;
REVOKE ALL ON public.payment_events, public.coupon_redemptions FROM authenticated;
REVOKE DELETE, TRUNCATE ON public.coupons FROM authenticated;
REVOKE ALL ON public.coupons FROM anon;
REVOKE INSERT, DELETE, TRUNCATE ON public.checkout_settings FROM anon, authenticated;
REVOKE UPDATE ON public.checkout_settings FROM anon;