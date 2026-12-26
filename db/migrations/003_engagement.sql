-- Members choose to appear on the leaderboard; nobody is listed by default.
ALTER TABLE members ADD COLUMN show_on_board boolean NOT NULL DEFAULT false;
CREATE TABLE body_weights (
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  weighed_on date NOT NULL,
  kg numeric(5,1) NOT NULL CHECK (kg BETWEEN 25 AND 350),
  PRIMARY KEY (member_id, weighed_on),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);
ALTER TABLE body_weights ENABLE ROW LEVEL SECURITY;
CREATE POLICY gym_isolation ON body_weights TO gym_app USING (gym_id = current_gym()) WITH CHECK (gym_id = current_gym());
GRANT SELECT, INSERT, UPDATE, DELETE ON body_weights TO gym_app, gym_system;
ALTER TABLE gyms ADD CONSTRAINT gyms_slug_reserved CHECK (slug <> 'admin');
ALTER TABLE gyms ADD CONSTRAINT gyms_prefix CHECK (invoice_prefix ~ '^[A-Z0-9]{1,4}$');
