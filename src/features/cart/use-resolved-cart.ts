import { useCart } from "./cart-context";

/** Cart plus the server-priced summary (kept for existing call sites). */
export function useResolvedCart() {
  const cart = useCart();
  return {
    cart,
    data: cart.summary,
    isLoading: cart.isLoading,
    isError: cart.isError,
    refetch: cart.refetch,
  };
}
