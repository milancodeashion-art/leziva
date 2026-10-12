import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useSession } from "@/features/auth/auth-context";
import type { ApiResult } from "@/lib/errors";
import {
  addToCart,
  clearCart,
  getCart,
  mergeGuestCart,
  removeFromCart,
  setCartQuantity,
} from "./cart.functions";
import { EMPTY_CART, type CartSummary } from "./cart.types";

export type CartItem = { variantId: string; qty: number };
type Result = ApiResult<CartSummary>;
type CartCtx = {
  items: CartItem[];
  count: number;
  hydrated: boolean;
  open: boolean;
  pending: boolean;
  summary: CartSummary | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  setOpen: (o: boolean) => void;
  add: (variantId: string, qty?: number) => Promise<Result>;
  setQty: (variantId: string, qty: number) => Promise<Result>;
  remove: (variantId: string) => Promise<Result>;
  clear: () => Promise<Result>;
};

const LEGACY_KEY = "leziva.cart.v1";
const Ctx = createContext<CartCtx | null>(null);

/**
 * Persistent cart. The database is the source of truth: signed-in customers
 * own an account cart; guests own a cart addressed by an httpOnly opaque
 * cookie. This provider only caches the server's summary.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const { session, loading: authLoading } = useSession();
  const userId = session?.user.id ?? null;
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const key = useMemo(() => ["cart", userId ?? "guest"], [userId]);

  const fetchCart = useServerFn(getCart);
  const addFn = useServerFn(addToCart);
  const qtyFn = useServerFn(setCartQuantity);
  const removeFn = useServerFn(removeFromCart);
  const clearFn = useServerFn(clearCart);
  const mergeFn = useServerFn(mergeGuestCart);

  // Sign-in: fold the guest cart into the account cart once per user per page load.
  const mergedFor = useRef<string | null>(null);
  const [mergeDone, setMergeDone] = useState(false);
  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      mergedFor.current = null;
      setMergeDone(true);
      return;
    }
    if (mergedFor.current === userId) return;
    mergedFor.current = userId;
    setMergeDone(false);
    mergeFn()
      .then((r) => {
        if (r.ok) {
          qc.setQueryData(["cart", userId], r.data.cart);
          if (r.data.merged > 0) toast.success("Items from your earlier visit were added to your bag.");
          if (r.data.skipped > 0)
            toast.message("Some earlier items were unavailable and weren't added.");
        }
      })
      .finally(() => setMergeDone(true));
  }, [authLoading, userId, mergeFn, qc]);

  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const r = await fetchCart();
      if (!r.ok) throw new Error(r.error.message);
      return r.data;
    },
    enabled: !authLoading && mergeDone,
    staleTime: 30_000,
  });

  const m = useMutation({
    mutationFn: (fn: () => Promise<Result>) => fn(),
    onSuccess: (r) => {
      if (r.ok) qc.setQueryData(key, r.data);
      else if (r.error.code === "OUT_OF_STOCK" || r.error.code === "NOT_FOUND")
        qc.invalidateQueries({ queryKey: key });
    },
  });
  const run = m.mutateAsync;

  const add = useCallback(
    (variantId: string, qty = 1) => run(() => addFn({ data: { variantId, qty } })),
    [run, addFn],
  );
  const setQty = useCallback(
    (variantId: string, qty: number) => run(() => qtyFn({ data: { variantId, qty } })),
    [run, qtyFn],
  );
  const remove = useCallback(
    (variantId: string) => run(() => removeFn({ data: { variantId } })),
    [run, removeFn],
  );
  const clear = useCallback(() => run(() => clearFn()), [run, clearFn]);

  // One-time import of the Phase 2 device-only bag into the server cart.
  const imported = useRef(false);
  useEffect(() => {
    if (!q.isSuccess || imported.current) return;
    imported.current = true;
    let legacy: unknown;
    try {
      legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? "null");
    } catch {
      legacy = null;
    }
    localStorage.removeItem(LEGACY_KEY);
    if (!Array.isArray(legacy)) return;
    const rows = legacy
      .filter((i) => typeof i?.variantId === "string" && Number.isInteger(i?.qty))
      .slice(0, 30) as CartItem[];
    (async () => {
      for (const r of rows) await add(r.variantId, Math.min(Math.max(1, r.qty), 10));
    })();
  }, [q.isSuccess, add]);

  const summary = q.data;
  const value = useMemo<CartCtx>(
    () => ({
      items: (summary ?? EMPTY_CART).lines.map((l) => ({
        variantId: l.variantId,
        qty: l.requestedQty,
      })),
      count: summary?.itemCount ?? 0,
      hydrated: q.isSuccess || q.isError,
      open,
      pending: m.isPending,
      summary,
      isLoading: q.isLoading,
      isError: q.isError,
      refetch: () => void q.refetch(),
      setOpen,
      add,
      setQty,
      remove,
      clear,
    }),
    [summary, q, open, m.isPending, add, setQty, remove, clear],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
