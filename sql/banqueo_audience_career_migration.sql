-- Visibilidad de Banqueo por carrera. Ejecutar una vez en Supabase SQL Editor.
-- NULL significa que la sesión es visible para todas las carreras.
ALTER TABLE banqueo_sessions
  ADD COLUMN IF NOT EXISTS audience_career_id UUID REFERENCES careers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_banqueo_audience_career
  ON banqueo_sessions(audience_career_id);

-- Carrera que puede ver la sesión de banqueo. NULL = todas las carreras.
