-- ============================================================
-- MIGRACIÃ“N: FLASHCARDS - Temas por Carrera y Ãrea
-- Ejecutar en phpMyAdmin (MySQL/MariaDB)
-- ============================================================

-- 1. Tabla de Temas (intermedia entre Ãrea y Mazo/Flashcards)
-- NOTE: Esta tabla ya existe en el schema base; este script agrega/ modifica columnas si faltan.
CREATE TABLE IF NOT EXISTS flashcard_topics (
  id CHAR(36) PRIMARY KEY,
  career_id CHAR(36) NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
  thematic_area VARCHAR(120) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  sort_order INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT NOW(),
  updated_at DATETIME NOT NULL DEFAULT NOW(),
  UNIQUE(career_id, thematic_area, name)
);

-- 2. Agregar topic_id a flashcard_decks (la tabla ya existe en schema base)
ALTER TABLE flashcard_decks ADD COLUMN IF NOT EXISTS topic_id CHAR(36) REFERENCES flashcard_topics(id) ON DELETE SET NULL;

-- 3. Ãndices
CREATE INDEX idx_flashcard_topics_career_area ON flashcard_topics(career_id, thematic_area);
CREATE INDEX idx_flashcard_decks_topic ON flashcard_decks(topic_id);

-- 4. Trigger para updated_at (MySQL usa evento en lugar de trigger PL/pgsql)
-- El backend (Node/Express) establecerÃ¡ updated_at al guardar.

-- 5. (Opcional) Seed de temas base para cada carrera
-- Se poblarÃ¡n desde el panel admin. Formato MySQL:
/*
INSERT INTO flashcard_topics (career_id, thematic_area, name, description, sort_order) VALUES
-- Medicina
((SELECT id FROM careers WHERE slug='medicina'), 'Salud PÃºblica', 'Pandemia y Endemia', 'Conceptos de epidemiologÃ­a bÃ¡sica', 1),
((SELECT id FROM careers WHERE slug='medicina'), 'Salud PÃºblica', 'Vigilancia EpidemiolÃ³gica', 'Sistemas de vigilancia y notificaciÃ³n', 2),
((SELECT id FROM careers WHERE slug='medicina'), 'GestiÃ³n de Servicios de Salud', 'PlanificaciÃ³n Sanitaria', 'PlanificaciÃ³n y gestiÃ³n de servicios', 1),
-- EnfermerÃ­a
((SELECT id FROM careers WHERE slug='enfermeria'), 'Salud PÃºblica', 'Pandemia y Endemia', 'Conceptos de epidemiologÃ­a bÃ¡sica', 1),
((SELECT id FROM careers WHERE slug='enfermeria'), 'Salud PÃºblica', 'Inmunizaciones', 'Programa nacional de inmunizaciones', 2),
-- Farmacia y BioquÃ­mica
((SELECT id FROM careers WHERE slug='farmacia-bioquimica'), 'FarmacoterapÃ©utica y PRM', 'Farmacovigilancia', 'NotificaciÃ³n de reacciones adversas', 1)
ON DUPLICATE KEY UPDATE thematic_area = VALUES(thematic_area);
*/

-- 6. Verificar
SELECT ft.id, c.name as career_name, ft.thematic_area, ft.name, ft.sort_order
FROM flashcard_topics ft
JOIN careers c ON c.id = ft.career_id
ORDER BY c.name, ft.thematic_area, ft.sort_order;
