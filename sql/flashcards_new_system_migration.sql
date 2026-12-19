-- ============================================================
-- MIGRACIÃ“N: NUEVO SISTEMA DE FLASHCARDS (SIN GIFT)
-- Ejecutar en phpMyAdmin (MySQL/MariaDB)
-- ============================================================

-- 1. TEMAS DE FLASHCARDS (Carrera â†’ Ãrea â†’ Tema)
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

-- NULL representa "Todas las carreras".
ALTER TABLE flashcard_topics MODIFY COLUMN career_id CHAR(36) NULL;
-- VacÃ­o representa "todos los grupos". Si se seleccionan grupos, solo ellos ven el tema.
ALTER TABLE flashcard_topics ADD COLUMN IF NOT EXISTS audience_group_ids JSON NOT NULL DEFAULT '[]';

-- 2. MAZOS DE FLASHCARDS (por tema)
CREATE TABLE IF NOT EXISTS flashcard_decks (
  id CHAR(36) PRIMARY KEY,
  deck_key VARCHAR(40) UNIQUE,
  topic_id CHAR(36) REFERENCES flashcard_topics(id) ON DELETE CASCADE,
  title VARCHAR(300) NOT NULL,
  description TEXT,
  category VARCHAR(80),
  total_cards INT DEFAULT 0,
  review_count INT DEFAULT 0,
  due_date VARCHAR(60),
  created_at DATETIME NOT NULL DEFAULT NOW(),
  updated_at DATETIME NOT NULL DEFAULT NOW()
);

-- Compatibilidad con instalaciones creadas antes de incluir updated_at.
ALTER TABLE flashcard_decks ADD COLUMN IF NOT EXISTS updated_at DATETIME NOT NULL DEFAULT NOW();

-- 3. FLASHCARDS INDIVIDUALES
CREATE TABLE IF NOT EXISTS flashcards (
  id CHAR(36) PRIMARY KEY,
  deck_id CHAR(36) NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
  card_order INT DEFAULT 0,
  -- Imagen
  image_url TEXT,
  image_width INT,
  image_height INT,
  image_fit VARCHAR(20) DEFAULT 'contain', -- 'contain' | 'cover'
  image_alt TEXT,
  -- Pregunta y respuesta
  question TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  -- RetroalimentaciÃ³n
  explanation TEXT,
  -- Metadata
  difficulty VARCHAR(20) DEFAULT 'Intermedio',
  tags JSON,
  status VARCHAR(20) DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT NOW(),
  updated_at DATETIME NOT NULL DEFAULT NOW()
);

-- 4. INTENTOS DE ESTUDIO (sesiÃ³n completa de un tema/mazo)
CREATE TABLE IF NOT EXISTS flashcard_attempts (
  id CHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic_id CHAR(36) REFERENCES flashcard_topics(id) ON DELETE SET NULL,
  deck_id CHAR(36) REFERENCES flashcard_decks(id) ON DELETE SET NULL,
  status VARCHAR(20) DEFAULT 'in_progress', -- 'in_progress' | 'completed'
  total_cards INT DEFAULT 0,
  studied_cards INT DEFAULT 0,
  correct_count INT DEFAULT 0,
  incorrect_count INT DEFAULT 0,
  started_at DATETIME NOT NULL DEFAULT NOW(),
  finished_at DATETIME,
  duration_seconds INT DEFAULT 0
);

-- 5. RESPUESTAS INDIVIDUALES POR INTENTO
CREATE TABLE IF NOT EXISTS flashcard_answers (
  id CHAR(36) PRIMARY KEY,
  attempt_id CHAR(36) NOT NULL REFERENCES flashcard_attempts(id) ON DELETE CASCADE,
  flashcard_id CHAR(36) NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  student_answer TEXT,
  correct_answer TEXT NOT NULL,
  is_correct BOOLEAN DEFAULT FALSE,
  time_spent_seconds INT DEFAULT 0,
  answered_at DATETIME NOT NULL DEFAULT NOW()
);

-- 6. PROGRESO ESPACIADO (SM-2) POR ALUMNO Y FLASHCARD
CREATE TABLE IF NOT EXISTS flashcard_progress (
  id CHAR(36) PRIMARY KEY,
  student_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  flashcard_id CHAR(36) NOT NULL REFERENCES flashcards(id) ON DELETE CASCADE,
  ease_factor DECIMAL(4,2) DEFAULT 2.50,
  interval_days INT DEFAULT 0,
  repetitions INT DEFAULT 0,
  due_date DATETIME,
  last_reviewed DATETIME,
  times_reviewed INT DEFAULT 0,
  UNIQUE(student_id, flashcard_id)
);

-- ÃNDICES
CREATE INDEX idx_flashcard_topics_career ON flashcard_topics(career_id);
CREATE INDEX idx_flashcard_topics_area ON flashcard_topics(thematic_area);
CREATE INDEX idx_flashcard_topics_audience_groups ON flashcard_topics (audience_group_ids);
CREATE INDEX idx_flashcard_decks_topic ON flashcard_decks(topic_id);
CREATE INDEX idx_flashcards_deck ON flashcards(deck_id);
CREATE INDEX idx_flashcards_status ON flashcards(status);
CREATE INDEX idx_flashcard_attempts_student ON flashcard_attempts(student_id);
CREATE INDEX idx_flashcard_attempts_topic ON flashcard_attempts(topic_id);
CREATE INDEX idx_flashcard_answers_attempt ON flashcard_answers(attempt_id);
CREATE INDEX idx_flashcard_answers_flashcard ON flashcard_answers(flashcard_id);
CREATE INDEX idx_flashcard_progress_student ON flashcard_progress(student_id);
CREATE INDEX idx_flashcard_progress_due ON flashcard_progress(due_date);

-- VerificaciÃ³n
SELECT 
  'flashcard_topics' as tabla, COUNT(*) as registros FROM flashcard_topics
UNION ALL
SELECT 'flashcard_decks', COUNT(*) FROM flashcard_decks
UNION ALL
SELECT 'flashcards', COUNT(*) FROM flashcards
UNION ALL
SELECT 'flashcard_attempts', COUNT(*) FROM flashcard_attempts
UNION ALL
SELECT 'flashcard_answers', COUNT(*) FROM flashcard_answers
UNION ALL
SELECT 'flashcard_progress', COUNT(*) FROM flashcard_progress;
