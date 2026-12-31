-- Migration: per-lift starting weight for plate math (run once).
-- null = standard bar (45 lb / 20 kg); a number = plate-loaded machine whose
-- own starting weight counts toward the total.
alter table lifts add column if not exists start_weight numeric;
