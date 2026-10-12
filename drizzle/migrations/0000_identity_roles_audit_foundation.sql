-- Roles
CREATE TYPE public.app_role AS ENUM ('super_admin','catalog_manager','order_manager','support_agent','customer');
CREATE TYPE public.account_status AS ENUM ('active','suspended','pending_deletion');
CREATE TYPE public.deletion_status AS ENUM ('pending','in_review','completed','rejected');

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- Profiles (passwords are hashed and stored by Cloud Auth, never here)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  normalized_email text NOT NULL,
  display_name text CHECK (display_name IS NULL OR char_length(display_name) <= 80),
  account_status public.account_status NOT NULL DEFAULT 'active',
  email_verified_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX profiles_normalized_email_key ON public.profiles (normalized_email);
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- User roles
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  granted_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
CREATE INDEX user_roles_role_idx ON public.user_roles (role);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role <> 'customer')
$$;

-- Profiles policies: own row, or staff read. Users may only edit display_name (column grant below).
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (display_name) ON public.profiles TO authenticated;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid() OR public.is_staff(auth.uid()));
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin'));
-- No insert/update/delete policies: role changes only via assign_role/revoke_role.

-- Audit log
CREATE TABLE public.audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid,
  action text NOT NULL CHECK (char_length(action) <= 100),
  resource_type text NOT NULL CHECK (char_length(resource_type) <= 60),
  resource_id text CHECK (resource_id IS NULL OR char_length(resource_id) <= 120),
  request_id text CHECK (request_id IS NULL OR char_length(request_id) <= 80),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_at_idx ON public.audit_logs (created_at DESC);
CREATE INDEX audit_logs_actor_created_idx ON public.audit_logs (actor_id, created_at DESC);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Super admins read audit log" ON public.audit_logs FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'super_admin'));

CREATE OR REPLACE FUNCTION public.write_audit(_actor uuid, _action text, _type text, _rid text, _req text, _meta jsonb)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.audit_logs (actor_id, action, resource_type, resource_id, request_id, metadata)
  VALUES (_actor, _action, _type, _rid, _req, COALESCE(_meta,'{}'::jsonb));
$$;
REVOKE ALL ON FUNCTION public.write_audit(uuid,text,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.write_audit(uuid,text,text,text,text,jsonb) TO service_role;

-- Role management (super_admin only, audited)
CREATE OR REPLACE FUNCTION public.assign_role(_target uuid, _role public.app_role, _request_id text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.user_roles (user_id, role, granted_by) VALUES (_target, _role, auth.uid()) ON CONFLICT DO NOTHING;
  PERFORM public.write_audit(auth.uid(), 'role.assign', 'user', _target::text, _request_id, jsonb_build_object('role', _role));
END $$;
CREATE OR REPLACE FUNCTION public.revoke_role(_target uuid, _role public.app_role, _request_id text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(),'super_admin') THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501'; END IF;
  IF _target = auth.uid() AND _role = 'super_admin' THEN RAISE EXCEPTION 'CANNOT_REVOKE_OWN_SUPER_ADMIN'; END IF;
  DELETE FROM public.user_roles WHERE user_id = _target AND role = _role;
  PERFORM public.write_audit(auth.uid(), 'role.revoke', 'user', _target::text, _request_id, jsonb_build_object('role', _role));
END $$;
REVOKE ALL ON FUNCTION public.assign_role(uuid,public.app_role,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_role(uuid,public.app_role,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_role(uuid,public.app_role,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_role(uuid,public.app_role,text) TO authenticated;

-- Data deletion requests
CREATE TABLE public.data_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  status public.deletion_status NOT NULL DEFAULT 'pending',
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  processed_by uuid,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deletion_requests_user_idx ON public.data_deletion_requests (user_id);
CREATE UNIQUE INDEX deletion_requests_one_open ON public.data_deletion_requests (user_id) WHERE status IN ('pending','in_review');
GRANT SELECT, INSERT ON public.data_deletion_requests TO authenticated;
GRANT ALL ON public.data_deletion_requests TO service_role;
ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own deletion requests" ON public.data_deletion_requests FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(),'super_admin') OR public.has_role(auth.uid(),'support_agent'));
CREATE POLICY "Users create own deletion request" ON public.data_deletion_requests FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND status = 'pending' AND processed_by IS NULL AND processed_at IS NULL);

-- Rate limiting (Postgres fixed-window; Redis substitute on edge runtime)
CREATE TABLE public.rate_limits (
  bucket text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);
CREATE INDEX rate_limits_window_idx ON public.rate_limits (window_start);
GRANT ALL ON public.rate_limits TO service_role;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.check_rate_limit(_bucket text, _limit integer, _window_seconds integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE w timestamptz := to_timestamp(floor(extract(epoch FROM now()) / _window_seconds) * _window_seconds); n integer;
BEGIN
  INSERT INTO public.rate_limits (bucket, window_start, hits) VALUES (left(_bucket,200), w, 1)
  ON CONFLICT (bucket, window_start) DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits INTO n;
  DELETE FROM public.rate_limits WHERE window_start < now() - interval '1 day' AND random() < 0.01;
  RETURN n <= _limit;
END $$;
REVOKE ALL ON FUNCTION public.check_rate_limit(text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text,integer,integer) TO service_role;

-- Readiness probe
CREATE OR REPLACE FUNCTION public.health_ping() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
GRANT EXECUTE ON FUNCTION public.health_ping() TO anon, authenticated;

-- Auth lifecycle: every public sign-up is a CUSTOMER
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, normalized_email, display_name, email_verified_at)
  VALUES (NEW.id, NEW.email, lower(trim(NEW.email)), left(NEW.raw_user_meta_data->>'display_name', 80), NEW.email_confirmed_at)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'customer') ON CONFLICT DO NOTHING;
  PERFORM public.write_audit(NEW.id, 'auth.register', 'user', NEW.id::text, NULL, '{}'::jsonb);
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.handle_user_updated() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.profiles SET
    email = NEW.email,
    normalized_email = lower(trim(NEW.email)),
    email_verified_at = NEW.email_confirmed_at,
    last_login_at = NEW.last_sign_in_at
  WHERE id = NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER on_auth_user_updated AFTER UPDATE OF email, email_confirmed_at, last_sign_in_at ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_user_updated();