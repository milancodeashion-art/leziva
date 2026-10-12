import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import { useSession } from "@/features/auth/auth-context";
import { getWishlistIds, setWishlisted } from "./wishlist.functions";

export function useWishlist() {
  const { session } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.href });
  const fetchIds = useServerFn(getWishlistIds);
  const save = useServerFn(setWishlisted);

  const ids = useQuery({
    queryKey: ["wishlist", "ids", session?.user.id],
    queryFn: () => fetchIds(),
    enabled: !!session,
  });

  const m = useMutation({
    mutationFn: (v: { productId: string; wishlisted: boolean }) => save({ data: v }),
    onMutate: async (v) => {
      const key = ["wishlist", "ids", session?.user.id];
      const prev = qc.getQueryData<string[]>(key);
      qc.setQueryData<string[]>(key, (old = []) =>
        v.wishlisted ? [...old, v.productId] : old.filter((i) => i !== v.productId),
      );
      return { prev, key };
    },
    onSuccess: (res, v, ctx) => {
      if (!res.ok) {
        qc.setQueryData(ctx!.key, ctx!.prev);
        toast.error(res.error.message);
        return;
      }
      toast.success(v.wishlisted ? "Saved to wishlist" : "Removed from wishlist");
      qc.invalidateQueries({ queryKey: ["wishlist", "items"] });
    },
    onError: (_e, _v, ctx) => {
      if (ctx) qc.setQueryData(ctx.key, ctx.prev);
      toast.error("Could not update wishlist.");
    },
  });

  const has = (productId: string) => !!ids.data?.includes(productId);
  const toggle = (productId: string) => {
    if (!session) {
      navigate({ to: "/auth", search: { next: path } });
      return;
    }
    m.mutate({ productId, wishlisted: !has(productId) });
  };
  return { has, toggle, pending: m.isPending };
}
