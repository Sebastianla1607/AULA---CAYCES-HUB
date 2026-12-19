-- =====================================================
-- MIGRACIÓN: VISIBILIDAD POR GRUPO (audience)
-- Ejecutar en phpMyAdmin (MySQL/MariaDB)
-- Agrega la columna audience_group_id al contenido publicado.
-- NULL = visible para TODOS los grupos.
-- Idempotente: puedes ejecutarlo varias veces sin problema.
-- =====================================================

-- MySQL 8.0+ soporta ADD COLUMN IF NOT EXISTS de forma nativa.
-- El schema base ya incluye estas columnas, pero el script es seguro para re-ejecutar.

-- Banqueo (sesiones de video)
ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_group_id CHAR(36) NULL REFERENCES career_groups(id) ON DELETE SET NULL;

-- Simulacros (exámenes globales)
ALTER TABLE exams ADD COLUMN IF NOT EXISTS audience_group_id CHAR(36) NULL REFERENCES career_groups(id) ON DELETE SET NULL;

-- Biblioteca (recursos y links de Drive)
ALTER TABLE library_items ADD COLUMN IF NOT EXISTS audience_group_id CHAR(36) NULL REFERENCES career_groups(id) ON DELETE SET NULL;

-- H5P / Juegos (+ URL del contenido hospedado)
ALTER TABLE h5p_contents ADD COLUMN IF NOT EXISTS audience_group_id CHAR(36) NULL REFERENCES career_groups(id) ON DELETE SET NULL;
ALTER TABLE h5p_contents ADD COLUMN IF NOT EXISTS content_url TEXT;

-- Índices para filtrado rápido (solo si la columna fue creada)
CREATE INDEX IF NOT EXISTS idx_banqueo_audience ON banqueo_sessions(audience_group_id);
CREATE INDEX IF NOT EXISTS idx_exams_audience ON exams(audience_group_id);
CREATE INDEX IF NOT EXISTS idx_library_audience ON library_items(audience_group_id);
CREATE INDEX IF NOT EXISTS idx_h5p_audience ON h5p_contents(audience_group_id);

-- Grupo que puede ver esta sesión. NULL = todos.
-- Grupo que puede ver este simulacro. NULL = todos.
-- Grupo que puede ver este recurso. NULL = todos.
-- Grupo que puede ver este juego. NULL = todos.
