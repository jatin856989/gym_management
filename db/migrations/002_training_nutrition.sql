-- A member's own copy of a split. Editing it never changes the library or anyone else's.
CREATE TABLE member_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  name text NOT NULL,
  source_key text,
  days jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);
CREATE UNIQUE INDEX member_splits_active ON member_splits (member_id) WHERE is_active;
CREATE INDEX member_splits_member ON member_splits (gym_id, member_id);

CREATE TABLE workouts (
  id uuid PRIMARY KEY, -- chosen by the phone, so a retried save is stored once
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  split_id uuid,
  day_index int,
  title text NOT NULL,
  trained_on date NOT NULL,
  duration_sec int NOT NULL CHECK (duration_sec BETWEEN 0 AND 86400),
  volume_kg numeric(10,1) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (gym_id, id),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id),
  FOREIGN KEY (gym_id, split_id) REFERENCES member_splits (gym_id, id)
);
CREATE INDEX workouts_member ON workouts (gym_id, member_id, trained_on DESC);

CREATE TABLE workout_sets (
  gym_id uuid NOT NULL REFERENCES gyms(id),
  workout_id uuid NOT NULL,
  member_id uuid NOT NULL,
  exercise text NOT NULL,
  set_no int NOT NULL,
  weight_kg numeric(6,2) NOT NULL CHECK (weight_kg BETWEEN 0 AND 1000),
  reps int NOT NULL CHECK (reps BETWEEN 1 AND 500),
  PRIMARY KEY (workout_id, exercise, set_no),
  FOREIGN KEY (gym_id, workout_id) REFERENCES workouts (gym_id, id) ON DELETE CASCADE,
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);
CREATE INDEX workout_sets_best ON workout_sets (gym_id, member_id, exercise, weight_kg DESC);

CREATE TABLE nutrition_plans (
  member_id uuid PRIMARY KEY,
  gym_id uuid NOT NULL REFERENCES gyms(id),
  profile jsonb NOT NULL,
  kcal int NOT NULL, protein_g int NOT NULL, carbs_g int NOT NULL, fat_g int NOT NULL,
  meals jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);

CREATE TABLE food_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  eaten_on date NOT NULL,
  meal text NOT NULL,
  food text NOT NULL,
  qty numeric(5,1) NOT NULL CHECK (qty > 0 AND qty <= 50),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id, eaten_on, meal, food),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);

CREATE TABLE water_logs (
  gym_id uuid NOT NULL REFERENCES gyms(id),
  member_id uuid NOT NULL,
  drunk_on date NOT NULL,
  glasses int NOT NULL CHECK (glasses BETWEEN 0 AND 40),
  PRIMARY KEY (member_id, drunk_on),
  FOREIGN KEY (gym_id, member_id) REFERENCES members (gym_id, id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['member_splits','workouts','workout_sets','nutrition_plans','food_logs','water_logs'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY gym_isolation ON %I TO gym_app USING (gym_id = current_gym()) WITH CHECK (gym_id = current_gym())', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO gym_app, gym_system', t);
  END LOOP;
END $$;
