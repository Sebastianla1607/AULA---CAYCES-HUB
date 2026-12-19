-- =====================================================
-- MIGRACIÓN: teachers + class_career_access
-- Ejecutar en phpMyAdmin (MySQL/MariaDB)
-- Compatible con el esquema real: classes.id y careers.id son CHAR(36).
-- =====================================================

-- Tabla de docentes
CREATE TABLE IF NOT EXISTS teachers (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  specialty   VARCHAR(255) NOT NULL DEFAULT '',
  avatar_url  VARCHAR(500) NOT NULL DEFAULT '',
  bio         TEXT NOT NULL DEFAULT '',
  status      VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at  DATETIME NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teachers_status ON teachers (status);

-- Tabla de visibilidad de clases por carrera.
-- class_id y career_id son CHAR(36) (UUID). Si existe una versión vieja con columnas
-- numéricas (BIGINT) se reconstruye: esa tabla solo guarda la matriz de permisos
-- y se vuelve a llenar desde el panel.

DROP TABLE IF EXISTS class_career_access;

CREATE TABLE IF NOT EXISTS class_career_access (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  career_id CHAR(36) NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
  UNIQUE (class_id, career_id)
);

CREATE INDEX IF NOT EXISTS idx_class_career_class ON class_career_access (class_id);
CREATE INDEX IF NOT EXISTS idx_class_career_career ON class_career_access (career_id);

-- Docentes del sistema. Se asignan a clases desde el panel admin.
-- Qué carreras pueden ver cada clase. Sin filas = todos la ven.
