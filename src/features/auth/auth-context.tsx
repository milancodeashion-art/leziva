import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

type AuthState = { session: Session | null; loading: boolean };
const Ctx = createContext<AuthState>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [state, setState] = useState<AuthState>({ session: null, loading: true });
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setState({ session: s, loading: false });
      if (event === "SIGNED_OUT") {
        qc.removeQueries({ queryKey: ["me"] });
        qc.removeQueries({ queryKey: ["wishlist"] });
        qc.removeQueries({ queryKey: ["addresses"] });
        qc.removeQueries({ queryKey: ["cart"] });
      }
    });
    supabase.auth
      .getSession()
      .then(({ data }) => setState({ session: data.session, loading: false }));
    return () => sub.subscription.unsubscribe();
  }, [qc]);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
