-- ============================================================
-- MIGRACIÓN: CASOS CLÍNICOS COMPLETOS
-- Ejecutar en phpMyAdmin (MySQL/MariaDB)
-- ============================================================

-- 1. Temas de casos clínicos (Carrera → Área → Tema)
-- NOTE: Esta tabla ya existe en el schema base; este script la modifica si es necesario.
CREATE TABLE IF NOT EXISTS clinical_topics (
  id CHAR(36) PRIMARY KEY,
  career_id CHAR(36) REFERENCES careers(id) ON DELETE CASCADE,
  thematic_area VARCHAR(120) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT,
  status VARCHAR(20) DEFAULT 'active',
  sort_order INT DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT NOW(),
  updated_at DATETIME NOT NULL DEFAULT NOW(),
  UNIQUE(career_id, thematic_area, name)
);

-- 2. Preguntas individuales de casos clínicos (formato JSON en lugar de JSONB)
CREATE TABLE IF NOT EXISTS clinical_questions (
  id CHAR(36) PRIMARY KEY,
  topic_id CHAR(36) NOT NULL REFERENCES clinical_topics(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  options JSON NOT NULL DEFAULT '[]',
  correct_answer TEXT NOT NULL,
  explanation TEXT DEFAULT '',
  legal_basis TEXT DEFAULT '',
  difficulty VARCHAR(20) DEFAULT 'Intermedio',
  status VARCHAR(20) DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT NOW()
);

-- 3. Intentos de casos clínicos
CREATE TABLE IF NOT EXISTS clinical_attempts (
  id CHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id CHAR(36) NOT NULL REFERENCES clinical_topics(id) ON DELETE CASCADE,
  status VARCHAR(20) DEFAULT 'in_progress', -- 'in_progress' | 'completed'
  total_questions INT DEFAULT 10,
  answered_questions INT DEFAULT 0,
  correct_answers INT DEFAULT 0,
  incorrect_answers INT DEFAULT 0,
  timed_out_count INT DEFAULT 0,
  score DECIMAL(5,2) DEFAULT 0,
  started_at DATETIME NOT NULL DEFAULT NOW(),
  finished_at DATETIME,
  duration_seconds INT DEFAULT 0
);

-- 4. Respuestas individuales por intento
CREATE TABLE IF NOT EXISTS clinical_attempt_answers (
  id CHAR(36) PRIMARY KEY,
  attempt_id CHAR(36) NOT NULL REFERENCES clinical_attempts(id) ON DELETE CASCADE,
  question_id CHAR(36) NOT NULL REFERENCES clinical_questions(id) ON DELETE CASCADE,
  selected_answer TEXT,
  is_correct BOOLEAN DEFAULT FALSE,
  time_spent_seconds INT DEFAULT 0,
  timed_out BOOLEAN DEFAULT FALSE,
  answered_at DATETIME NOT NULL DEFAULT NOW()
);

-- 5. Historial de preguntas vistas por alumno (anti-repetición)
CREATE TABLE IF NOT EXISTS student_clinical_history (
  id CHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id CHAR(36) NOT NULL REFERENCES clinical_questions(id) ON DELETE CASCADE,
  topic_id CHAR(36) NOT NULL REFERENCES clinical_topics(id) ON DELETE CASCADE,
  times_shown INT DEFAULT 1,
  last_shown_at DATETIME,
  UNIQUE(student_id, question_id)
);

-- 6. Índices
CREATE INDEX idx_clinical_topics_career ON clinical_topics(career_id);
CREATE INDEX idx_clinical_topics_area ON clinical_topics(thematic_area);
CREATE INDEX idx_clinical_topics_career_area ON clinical_topics(career_id, thematic_area);
CREATE INDEX idx_clinical_questions_topic ON clinical_questions(topic_id);
CREATE INDEX idx_clinical_attempts_student ON clinical_attempts(student_id);
CREATE INDEX idx_clinical_attempts_topic ON clinical_attempts(topic_id);
CREATE INDEX idx_clinical_attempt_answers_attempt ON clinical_attempt_answers(attempt_id);
CREATE INDEX idx_student_clinical_history_student ON student_clinical_history(student_id);
CREATE INDEX idx_student_clinical_history_topic ON student_clinical_history(student_id, topic_id);

-- 7. Estructura verificada (sin triggers MySQL; el backend gestiona updated_at)
SELECT 'clinical_topics' as tabla, COUNT(*) as registros FROM clinical_topics
UNION ALL
SELECT 'clinical_questions', COUNT(*) FROM clinical_questions
UNION ALL
SELECT 'clinical_attempts', COUNT(*) FROM clinical_attempts
UNION ALL
SELECT 'clinical_attempt_answers', COUNT(*) FROM clinical_attempt_answers
UNION ALL
SELECT 'student_clinical_history', COUNT(*) FROM student_clinical_history;