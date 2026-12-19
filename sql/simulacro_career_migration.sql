-- ============================================================
-- MIGRACIÃ“N: Simulacros (exams) por CARRERA en lugar de GRUPO
-- Ejecutar en phpMyAdmin (MySQL/MariaDB)
-- ============================================================

-- 1. Agregar columna audience_career_id a la tabla exams
ALTER TABLE exams ADD COLUMN IF NOT EXISTS audience_career_id CHAR(36) NULL REFERENCES careers(id);

-- 2. Ãndice para filtro rÃ¡pido por carrera
CREATE INDEX idx_exams_audience_career ON exams(audience_career_id);

-- 3. (Opcional) Migrar datos existentes:
--    Si hay exÃ¡menes con audience_group_id, copiar el career_id del grupo
-- UPDATE exams SET audience_career_id = (
--   SELECT g.career_id FROM career_groups g WHERE g.id = exams.audience_group_id
-- )
-- WHERE audience_group_id IS NOT NULL AND audience_career_id IS NULL;

-- 4. Verificar
SELECT exam_key, title, audience_group_id, audience_career_id FROM exams ORDER BY created_at DESC;
