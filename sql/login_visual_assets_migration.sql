-- ============================================================
-- ENCAPS MASTER · Imágenes de bienvenida y acceso
-- Ejecutar UNA sola vez en phpMyAdmin (MySQL/MariaDB).
-- Las imágenes se guardan como LONGBLOB.
-- ============================================================

CREATE TABLE IF NOT EXISTS login_visual_assets (
  asset_key VARCHAR(50) PRIMARY KEY CHECK (asset_key IN (
    'hero',
    'enfermeria',
    'odontologia',
    'obstetricia',
    'farmacia-bioquimica',
    'biologia',
    'nutricion',
    'tecnologia-medica',
    'medicina',
    'trabajo-social',
    'psicologia'
  )),
  content_type VARCHAR(100) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  image_data LONGBLOB NOT NULL,
  byte_size INTEGER NOT NULL CHECK (byte_size > 0 AND byte_size <= 2500000),
  updated_at DATETIME NOT NULL DEFAULT NOW()
);

-- Imágenes editables del inicio de sesión y selección de carreras.
