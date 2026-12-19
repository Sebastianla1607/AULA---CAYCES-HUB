-- SISTEMA DE PRUEBA GRATUITA ENCAPS / CAYCES
-- Ejecutar UNA sola vez en phpMyAdmin (MySQL/MariaDB).
-- La configuración no habilita a nadie por sí sola: un usuario solo queda
-- restringido cuando el administrador le crea una fila en free_trial_accounts.

CREATE TABLE IF NOT EXISTS free_trial_settings (
  singleton TINYINT(1) PRIMARY KEY DEFAULT 1 CHECK (singleton IN (0,1)),
  default_class_key VARCHAR(36),
  default_flashcard_deck_key VARCHAR(36),
  default_clinical_topic_id CHAR(36),
  default_h5p_content_key VARCHAR(255),
  default_banqueo_session_id INTEGER,
  default_exam_key VARCHAR(36),
  default_duration_days INTEGER NOT NULL DEFAULT 7 CHECK (default_duration_days BETWEEN 1 AND 90),
  updated_at DATETIME NOT NULL DEFAULT NOW()
);

INSERT INTO free_trial_settings (singleton)
VALUES (1)
ON DUPLICATE KEY UPDATE singleton = VALUES(singleton);

CREATE TABLE IF NOT EXISTS free_trial_accounts (
  user_id CHAR(36) PRIMARY KEY,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'finished', 'disabled')),
  requested_at DATETIME NOT NULL DEFAULT NOW(),
  activated_at DATETIME,
  expires_at DATETIME,
  finished_at DATETIME,
  disabled_at DATETIME,
  last_access_at DATETIME,
  assigned_class_key VARCHAR(36),
  assigned_flashcard_deck_key VARCHAR(36),
  assigned_clinical_topic_id CHAR(36),
  assigned_h5p_content_key VARCHAR(255),
  assigned_banqueo_session_id INTEGER,
  assigned_exam_key VARCHAR(36),
  started_class_key VARCHAR(36),
  started_class_at DATETIME,
  opened_content_json JSON NOT NULL DEFAULT '[]',
  admin_note TEXT NOT NULL DEFAULT '',
  updated_at DATETIME NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS free_trial_accounts_status_idx ON free_trial_accounts(status);
CREATE INDEX IF NOT EXISTS free_trial_accounts_requested_at_idx ON free_trial_accounts(requested_at DESC);

-- Configuración global de los únicos contenidos disponibles durante una prueba gratuita.
-- Estado, límites y actividad persistente de cada prueba gratuita.
