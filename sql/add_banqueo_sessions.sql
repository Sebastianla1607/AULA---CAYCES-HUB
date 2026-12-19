-- =====================================================
-- MIGRACIÓN: Tabla banqueo_sessions
-- Ejecutar en phpMyAdmin (MySQL/MariaDB)
-- =====================================================

CREATE TABLE IF NOT EXISTS banqueo_sessions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT '',
  video_url TEXT NOT NULL DEFAULT '',
  poster_url TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 0,
  lecturer TEXT NOT NULL DEFAULT '',
  lecturer_role TEXT NOT NULL DEFAULT '',
  topic_label TEXT NOT NULL DEFAULT '',
  apuntes_json TEXT NOT NULL DEFAULT '[]',
  base_legal_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'hidden')),
  created_at DATETIME NOT NULL DEFAULT NOW(),
  updated_at DATETIME NOT NULL DEFAULT NOW()
);

-- Índice para ordenar rápido (solo si no existe)
CREATE INDEX IF NOT EXISTS idx_banqueo_sessions_order ON banqueo_sessions (sort_order ASC, id ASC);
CREATE INDEX IF NOT EXISTS idx_banqueo_sessions_status ON banqueo_sessions (status);

-- Sesiones de video del Banqueo. Gestionadas desde el panel admin → 🔥 Banqueo.
