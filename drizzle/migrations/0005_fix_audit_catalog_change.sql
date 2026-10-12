CREATE OR REPLACE FUNCTION public.audit_catalog_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o jsonb := CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN to_jsonb(OLD) END;
        n jsonb := CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN to_jsonb(NEW) END;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    PERFORM public.write_audit(auth.uid(), 'catalog.' || TG_TABLE_NAME || '.' || lower(TG_OP), TG_TABLE_NAME,
      COALESCE(n->>'id', o->>'id'), NULL,
      CASE WHEN o ? 'status' AND n ? 'status' AND o->>'status' IS DISTINCT FROM n->>'status'
        THEN jsonb_build_object('status_from', o->>'status', 'status_to', n->>'status') ELSE '{}'::jsonb END);
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;