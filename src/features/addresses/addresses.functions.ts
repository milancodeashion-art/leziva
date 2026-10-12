import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { AppError, ok, toFailure } from "@/lib/errors";
import { addressSchema } from "./schemas";

const cols = "id, full_name, phone, line1, line2, city, state, pincode, is_default";

export const listAddresses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("addresses")
      .select(cols)
      .eq("user_id", context.userId)
      .order("is_default", { ascending: false })
      .order("created_at");
    return data ?? [];
  });

export const saveAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    addressSchema.extend({ id: z.string().uuid().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { count } = await sb
      .from("addresses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId);
    if (!data.id && (count ?? 0) >= 10)
      return toFailure(new AppError("VALIDATION_ERROR", "You can save up to 10 addresses."));
    const makeDefault = data.isDefault || (count ?? 0) === 0;
    if (makeDefault)
      await sb
        .from("addresses")
        .update({ is_default: false })
        .eq("user_id", context.userId)
        .eq("is_default", true);
    const row = {
      user_id: context.userId,
      full_name: data.fullName,
      phone: data.phone,
      line1: data.line1,
      line2: data.line2 || null,
      city: data.city,
      state: data.state,
      pincode: data.pincode,
      is_default: makeDefault,
    };
    const { error } = data.id
      ? await sb.from("addresses").update(row).eq("id", data.id).eq("user_id", context.userId)
      : await sb.from("addresses").insert(row);
    if (error)
      return toFailure(new AppError("VALIDATION_ERROR", "Please check the address details."));
    return ok(true);
  });

export const deleteAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("addresses")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    if (error) return toFailure(new AppError("INTERNAL_ERROR", "Could not remove address."));
    return ok(true);
  });
