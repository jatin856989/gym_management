-- Gyms and fitness centres moved to 5% GST on 22 September 2025. Existing plans are left as they are.
ALTER TABLE plans ALTER COLUMN gst_rate SET DEFAULT 5;
