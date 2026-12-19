-- ============================================================
-- VISIBILIDAD POR GRUPO PARA FLASHCARDS Y CASOS CLÃNICOS
-- Ejecutar una sola vez en phpMyAdmin (MySQL/MariaDB)
-- Un arreglo vacÃ­o significa que el tema se muestra a todos los grupos.
-- Usamos JSON en lugar de UUID[] de PostgreSQL.
-- ============================================================

ALTER TABLE flashcard_topics
  ADD COLUMN IF NOT EXISTS audience_group_ids JSON NOT NULL DEFAULT '[]';

ALTER TABLE clinical_topics
  ADD COLUMN IF NOT EXISTS audience_group_ids JSON NOT NULL DEFAULT '[]';

CREATE INDEX idx_flashcard_topics_audience_groups ON flashcard_topics (audience_group_ids);
CREATE INDEX idx_clinical_topics_audience_groups ON clinical_topics (audience_group_ids);
 
