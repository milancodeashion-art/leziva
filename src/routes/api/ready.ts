import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

/** Readiness: verifies the database answers. Reports only up/down, no infra details. */
export const Route = createFileRoute("/api/ready")({
  server: {
    handlers: {
      GET: async () => {
        const url = process.env["SUPABASE_URL"];
        const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
        let database: "up" | "down" = "down";
        if (url && key) {
          try {
            const client = createClient(url, key, {
              auth: { persistSession: false },
              global: {
                fetch: (input, init) => {
                  const h = new Headers(init?.headers);
                  if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
                    h.delete("Authorization");
                  h.set("apikey", key);
                  return fetch(input, { ...init, headers: h, signal: AbortSignal.timeout(3000) });
                },
              },
            });
            const { data, error } = await client.rpc("health_ping");
            if (!error && data === true) database = "up";
          } catch {
            database = "down";
          }
        }
        const ready = database === "up";
        return Response.json(
          { ok: ready, data: { status: ready ? "ready" : "not_ready", checks: { database } } },
          { status: ready ? 200 : 503, headers: { "cache-control": "no-store" } },
        );
      },
    },
  },
});
