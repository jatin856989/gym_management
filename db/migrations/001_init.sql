-- Multi-gym schema. Money is stored as integer paise. Times are timestamptz.
-- The web app connects as gym_app (RLS enforced) and sets app.gym_id per transaction.
-- Login, the admin panel and the worker's cross-gym scans connect as gym_system (BYPASSRLS).
-- Both roles are created by the database bootstrap script, not here.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE FUNCTION current_gym() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.gym_id', true), '')::uuid $$;

CREATE TABLE gyms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{3,40}$'),
  phone text, email text, address text, timings text, maps_url text, review_url text,
  gstin text,
  state_code char(2) NOT NULL,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  invoice_prefix text NOT NULL DEFAULT 'INV',
  upi_id text,
  checkin_secret text NOT NULL,
  whatsapp_mode text NOT NULL DEFAULT 'manual' CHECK (whatsapp_mode IN ('manual','auto')),
  whatsapp_phone_id text UNIQUE,
  -- Third-party credentials, encrypted by the app before they are stored.
  secrets_enc text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- gym_id is NULL only for platform admins.
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid REFERENCES gyms(id),
  role text NOT NULL CHECK (role IN ('admin','owner','manager','front_desk','sales','trainer','member')),
  name text NOT NULL,
  login text NOT NULL,
  password_hash text NOT NULL,
  must_change_password boolean NOT NULL DEFAULT false,
  totp_secret_enc text,
  totp_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'admin') = (gym_id IS NULL)),
  UNIQUE (gym_id, id)
);
CREATE UNIQUE INDEX users_login_gym ON users (gym_id, lower(login)) WHERE gym_id IS NOT NULL;
CREATE UNIQUE INDEX users_login_admin ON users (lower(login)) WHERE gym_id IS NULL;

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mfa_pending boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE INDEX sessions_expiry ON sessions (expires_at);

CREATE TABLE plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  name text NOT NULL,
  duration_days int NOT NULL CHECK (duration_days > 0),
  price_paise bigint NOT NULL CHECK (price_paise >= 0),
  gst_rate numeric(5,2) NOT NULL DEFAULT 18 CHECK (gst_rate BETWEEN 0 AND 100),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, id)
);

CREATE TABLE members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  user_id uuid,
  name text NOT NULL,
  phone text NOT NULL,
  email text, gender text, date_of_birth date, photo_key text, notes text,
  state_code char(2),
  gstin text,
  referral_code text NOT NULL,
  referred_by uuid,
  whatsapp_opt_in boolean NOT NULL DEFAULT false,
  joined_on date NOT NULL DEFAULT current_date,
  last_visit_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, id),
  UNIQUE (gym_id, referral_code),
  FOREIGN KEY (gym_id, user_id) REFERENCES users (gym_id, id),
  FOREIGN KEY (gym_id, referred_by) REFERENCES members (gym_id, id)
);
CREATE UNIQUE INDEX members_phone ON members (gym_id, phone) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX members_user ON members (user_id) WHERE user_id IS NOT NULL;
CREATE INDEX members_name_trgm ON members USING gin (name gin_trgm_ops);
CREATE INDEX members_list ON members (gym_id, created_at DESC, id) WHERE deleted_at IS NULL;
CREATE INDEX members_last_visit ON members (gym_id, last_visit_at) WHERE deleted_at IS NULL;

CREATE TABLE memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  plan_id uuid NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on),
  UNIQUE (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id),
  FOREIGN KEY (gym_id, plan_id) REFERENCES plans (gym_id, id)
);
CREATE INDEX memberships_member ON memberships (gym_id, member_id, ends_on DESC);
CREATE INDEX memberships_expiry ON memberships (gym_id, ends_on) WHERE cancelled_at IS NULL;

-- One row per gym and financial year; UPDATE ... RETURNING gives gapless numbers.
CREATE TABLE invoice_counters (
  gym_id uuid NOT NULL REFERENCES gyms(id),
  financial_year text NOT NULL,
  last_number int NOT NULL DEFAULT 0,
  PRIMARY KEY (gym_id, financial_year)
);

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  membership_id uuid,
  number text NOT NULL,
  financial_year text NOT NULL,
  issued_on date NOT NULL,
  due_on date NOT NULL,
  description text NOT NULL,
  -- Party details are copied so later profile edits never alter an issued invoice.
  seller jsonb NOT NULL,
  buyer jsonb NOT NULL,
  discount_paise bigint NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  taxable_paise bigint NOT NULL CHECK (taxable_paise >= 0),
  gst_rate numeric(5,2) NOT NULL,
  cgst_paise bigint NOT NULL DEFAULT 0,
  sgst_paise bigint NOT NULL DEFAULT 0,
  igst_paise bigint NOT NULL DEFAULT 0,
  total_paise bigint NOT NULL,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise),
  CHECK (igst_paise = 0 OR (cgst_paise = 0 AND sgst_paise = 0)),
  UNIQUE (gym_id, number),
  UNIQUE (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id),
  FOREIGN KEY (gym_id, membership_id) REFERENCES memberships (gym_id, id)
);
CREATE INDEX invoices_member ON invoices (gym_id, member_id, issued_on DESC);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  invoice_id uuid NOT NULL,
  method text NOT NULL CHECK (method IN ('upi','cash','card','bank_transfer','razorpay')),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  reference text,
  razorpay_payment_id text UNIQUE,
  idempotency_key text NOT NULL,
  recorded_by uuid,
  paid_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  UNIQUE (gym_id, idempotency_key),
  FOREIGN KEY (gym_id, invoice_id) REFERENCES invoices (gym_id, id),
  FOREIGN KEY (gym_id, recorded_by) REFERENCES users (gym_id, id)
);
CREATE INDEX payments_paid ON payments (gym_id, paid_at DESC);
CREATE INDEX payments_invoice ON payments (gym_id, invoice_id);

CREATE TABLE payment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  invoice_id uuid NOT NULL,
  razorpay_link_id text NOT NULL UNIQUE,
  short_url text NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','expired','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (gym_id, invoice_id) REFERENCES invoices (gym_id, id)
);
CREATE INDEX payment_links_invoice ON payment_links (gym_id, invoice_id);

CREATE TABLE enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  name text NOT NULL,
  phone text NOT NULL,
  goal text,
  source text NOT NULL CHECK (source IN ('web','qr','referral','walk_in','whatsapp')),
  referred_by uuid,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','trial_booked','trial_done','won','lost')),
  score int NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
  next_follow_up_on date,
  assigned_to uuid,
  member_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, id),
  FOREIGN KEY (gym_id, referred_by) REFERENCES members (gym_id, id),
  FOREIGN KEY (gym_id, assigned_to) REFERENCES users (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);
CREATE INDEX enquiries_calls ON enquiries (gym_id, next_follow_up_on, score DESC) WHERE status NOT IN ('won','lost');
CREATE INDEX enquiries_list ON enquiries (gym_id, created_at DESC, id);
CREATE INDEX enquiries_phone ON enquiries (gym_id, phone);

CREATE TABLE call_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  enquiry_id uuid,
  member_id uuid,
  outcome text NOT NULL CHECK (outcome IN ('interested','no_answer','call_later','not_interested','joined')),
  note text,
  called_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(enquiry_id, member_id) = 1),
  FOREIGN KEY (gym_id, enquiry_id) REFERENCES enquiries (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id),
  FOREIGN KEY (gym_id, called_by) REFERENCES users (gym_id, id)
);
CREATE INDEX call_logs_enquiry ON call_logs (gym_id, enquiry_id, created_at DESC);
CREATE INDEX call_logs_member ON call_logs (gym_id, member_id, created_at DESC);

CREATE TABLE trial_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  weekday int NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts_at time NOT NULL,
  capacity int NOT NULL CHECK (capacity > 0),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (gym_id, weekday, starts_at),
  UNIQUE (gym_id, id)
);

CREATE TABLE trial_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  slot_id uuid NOT NULL,
  enquiry_id uuid NOT NULL,
  trial_on date NOT NULL,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','showed','no_show','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (gym_id, slot_id) REFERENCES trial_slots (gym_id, id),
  FOREIGN KEY (gym_id, enquiry_id) REFERENCES enquiries (gym_id, id)
);
CREATE INDEX trial_bookings_day ON trial_bookings (gym_id, trial_on, slot_id);
CREATE UNIQUE INDEX trial_bookings_once ON trial_bookings (enquiry_id, trial_on) WHERE status <> 'cancelled';

CREATE TABLE check_ins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  method text NOT NULL CHECK (method IN ('qr','manual')),
  -- Gym-local date, so a member counts once a day.
  visit_on date NOT NULL,
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, member_id, visit_on),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);
CREATE INDEX check_ins_day ON check_ins (gym_id, visit_on);

CREATE TABLE classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  name text NOT NULL,
  trainer_id uuid,
  weekday int NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts_at time NOT NULL,
  duration_min int NOT NULL CHECK (duration_min > 0),
  capacity int NOT NULL CHECK (capacity > 0),
  is_active boolean NOT NULL DEFAULT true,
  UNIQUE (gym_id, id),
  FOREIGN KEY (gym_id, trainer_id) REFERENCES users (gym_id, id)
);

CREATE TABLE class_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  class_id uuid NOT NULL,
  member_id uuid NOT NULL,
  class_on date NOT NULL,
  status text NOT NULL CHECK (status IN ('booked','waitlisted','cancelled','attended')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY (gym_id, class_id) REFERENCES classes (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);
CREATE UNIQUE INDEX class_bookings_once ON class_bookings (class_id, class_on, member_id) WHERE status <> 'cancelled';
CREATE INDEX class_bookings_day ON class_bookings (gym_id, class_id, class_on, created_at);
CREATE INDEX class_bookings_member ON class_bookings (gym_id, member_id, class_on DESC);

CREATE TABLE programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  kind text NOT NULL CHECK (kind IN ('workout','diet')),
  title text NOT NULL,
  content jsonb NOT NULL,
  created_by uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, id),
  FOREIGN KEY (gym_id, created_by) REFERENCES users (gym_id, id)
);

CREATE TABLE program_assignments (
  gym_id uuid NOT NULL REFERENCES gyms(id),
  program_id uuid NOT NULL,
  member_id uuid NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (gym_id, member_id, program_id),
  FOREIGN KEY (gym_id, program_id) REFERENCES programs (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);

CREATE TABLE testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  rating int CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL,
  publish_consent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);
CREATE INDEX testimonials_list ON testimonials (gym_id, created_at DESC);

-- Outbox: written in the same transaction as the event, delivered by the worker.
-- dedupe_key stops the same reminder being sent twice.
CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  channel text NOT NULL CHECK (channel IN ('whatsapp','push')),
  recipient text NOT NULL,
  template text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  dedupe_key text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','delivered','read','failed')),
  attempts int NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  provider_id text UNIQUE,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, dedupe_key)
);
CREATE INDEX messages_due ON messages (next_attempt_at) WHERE status IN ('queued','sending');

CREATE TABLE push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  user_id uuid NOT NULL,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (gym_id, user_id) REFERENCES users (gym_id, id) ON DELETE CASCADE
);
CREATE INDEX push_subscriptions_user ON push_subscriptions (gym_id, user_id);

-- Webhooks are recorded once per provider event, so retries have no effect.
CREATE TABLE webhook_events (
  provider text NOT NULL,
  event_id text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, event_id)
);

CREATE TABLE feature_flags (
  gym_id uuid NOT NULL REFERENCES gyms(id),
  key text NOT NULL,
  enabled boolean NOT NULL,
  PRIMARY KEY (gym_id, key)
);

CREATE TABLE audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  gym_id uuid REFERENCES gyms(id),
  user_id uuid REFERENCES users(id),
  action text NOT NULL,
  entity text, entity_id text,
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_gym ON audit_logs (gym_id, created_at DESC);

-- Row Level Security: with no app.gym_id set, gym_app sees nothing.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users','plans','members','memberships','invoice_counters','invoices','payments',
    'payment_links','enquiries','call_logs','trial_slots','trial_bookings','check_ins',
    'classes','class_bookings','programs','program_assignments','testimonials',
    'messages','push_subscriptions','feature_flags','audit_logs']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY gym_isolation ON %I TO gym_app USING (gym_id = current_gym()) WITH CHECK (gym_id = current_gym())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO gym_app', t);
  END LOOP;
END $$;

ALTER TABLE gyms ENABLE ROW LEVEL SECURITY;
CREATE POLICY gym_isolation ON gyms TO gym_app USING (id = current_gym()) WITH CHECK (id = current_gym());
GRANT SELECT, UPDATE ON gyms TO gym_app;

-- Financial and audit history cannot be deleted by the web app.
REVOKE DELETE ON invoices, payments, invoice_counters FROM gym_app;
REVOKE UPDATE, DELETE ON audit_logs FROM gym_app;

-- sessions and webhook_events are reachable only through gym_system.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO gym_system;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO gym_app, gym_system;
