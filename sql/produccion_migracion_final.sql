-- ============================================================
-- MIGRACIÃ“N FINAL DE PRODUCCIÃ“N (MySQL/MariaDB)
-- Ejecutar en phpMyAdmin una sola vez.
-- Es seguro volver a ejecutarlo: no borra datos.
-- ============================================================

-- Flashcards y Casos ClÃ­nicos: grupos permitidos.
-- '{}' (vacÃ­o) significa disponible para todos los grupos.
ALTER TABLE flashcard_decks
  ADD COLUMN IF NOT EXISTS updated_at DATETIME NOT NULL DEFAULT NOW();

ALTER TABLE flashcard_topics
  ADD COLUMN IF NOT EXISTS audience_group_ids JSON NOT NULL DEFAULT '[]';

ALTER TABLE clinical_topics
  ADD COLUMN IF NOT EXISTS audience_group_ids JSON NOT NULL DEFAULT '{}';

-- Ãndices para filtrado rÃ¡pido (MySQL usa Ã­ndice simple en columna JSON)
CREATE INDEX idx_flashcard_topics_audience_groups ON flashcard_topics (audience_group_ids);
CREATE INDEX idx_clinical_topics_audience_groups ON clinical_topics (audience_group_ids);

-- Banqueo: permitir seleccionar varias carreras y varios grupos.
-- Se conserva la columna antigua durante la migraciï¿½n para no perder visibilidad.
ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_career_id CHAR(36) NULL REFERENCES careers(id) ON DELETE SET NULL;

ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_career_ids JSON NOT NULL DEFAULT '{}';

ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_group_ids JSON NOT NULL DEFAULT '{}';

UPDATE banqueo_sessions
SET audience_career_ids = JSON_ARRAY(audience_career_id)
WHERE audience_career_id IS NOT NULL
  AND COALESCE(JSON_LENGTH(audience_career_ids), 0) = 0;

CREATE INDEX idx_banqueo_audience_career_ids ON banqueo_sessions (audience_career_ids);
CREATE INDEX idx_banqueo_audience_group_ids ON banqueo_sessions (audience_group_ids);
