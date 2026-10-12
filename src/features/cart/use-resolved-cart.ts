import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { resolveCart } from "./cart.functions";
import { useCart } from "./cart-context";

export function useResolvedCart() {
  const cart = useCart();
  const resolve = useServerFn(resolveCart);
  const q = useQuery({
    queryKey: ["cart", cart.items],
    queryFn: () => resolve({ data: { items: cart.items } }),
    enabled: cart.hydrated,
    placeholderData: (prev) => prev,
  });
  return { cart, ...q };
}
