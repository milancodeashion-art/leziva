import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { MAX_QTY_PER_LINE } from "./cart.functions";

export type CartItem = { variantId: string; qty: number };
type CartCtx = {
  items: CartItem[];
  count: number;
  hydrated: boolean;
  open: boolean;
  setOpen: (o: boolean) => void;
  add: (variantId: string, qty?: number) => void;
  setQty: (variantId: string, qty: number) => void;
  remove: (variantId: string) => void;
};

const KEY = "leziva.cart.v1";
const Ctx = createContext<CartCtx | null>(null);
const UUID = /^[0-9a-f-]{36}$/i;

function read(): CartItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (i) =>
          typeof i?.variantId === "string" && UUID.test(i.variantId) && Number.isInteger(i.qty),
      )
      .map((i) => ({ variantId: i.variantId, qty: Math.min(Math.max(1, i.qty), MAX_QTY_PER_LINE) }))
      .slice(0, 30);
  } catch {
    return [];
  }
}

/**
 * Guest-friendly cart stored on the device (ids + quantities only).
 * Prices and stock are always re-read from the server via resolveCart.
 * Server-side carts for signed-in customers arrive with checkout.
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setItems(read());
    setHydrated(true);
    const onStorage = (e: StorageEvent) => e.key === KEY && setItems(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => {
    if (hydrated) localStorage.setItem(KEY, JSON.stringify(items));
  }, [items, hydrated]);

  const add = useCallback((variantId: string, qty = 1) => {
    setItems((prev) => {
      const found = prev.find((i) => i.variantId === variantId);
      if (found)
        return prev.map((i) =>
          i.variantId === variantId ? { ...i, qty: Math.min(i.qty + qty, MAX_QTY_PER_LINE) } : i,
        );
      return [...prev, { variantId, qty: Math.min(qty, MAX_QTY_PER_LINE) }].slice(0, 30);
    });
  }, []);
  const setQty = useCallback((variantId: string, qty: number) => {
    setItems((prev) =>
      prev.map((i) =>
        i.variantId === variantId ? { ...i, qty: Math.min(Math.max(1, qty), MAX_QTY_PER_LINE) } : i,
      ),
    );
  }, []);
  const remove = useCallback(
    (variantId: string) => setItems((prev) => prev.filter((i) => i.variantId !== variantId)),
    [],
  );

  const value = useMemo(
    () => ({
      items,
      count: items.reduce((s, i) => s + i.qty, 0),
      hydrated,
      open,
      setOpen,
      add,
      setQty,
      remove,
    }),
    [items, hydrated, open, add, setQty, remove],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
