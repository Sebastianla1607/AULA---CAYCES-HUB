-- Grupos con una o varias carreras.
-- Ejecutar una sola vez en phpMyAdmin (MySQL/MariaDB).

CREATE TABLE IF NOT EXISTS career_group_careers (
  group_id CHAR(36) NOT NULL REFERENCES career_groups(id) ON DELETE CASCADE,
  career_id CHAR(36) NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, career_id)
);

-- Conserva todos los grupos existentes: su carrera anterior pasa a ser
-- la primera carrera asociada al grupo.
INSERT INTO career_group_careers (group_id, career_id)
SELECT id, career_id
FROM career_groups
WHERE career_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_career_group_careers_career
  ON career_group_careers(career_id);

-- Carreras habilitadas por grupo. Un grupo puede pertenecer a una o varias carreras.
