-- CAYCES Premium · Complementos para MySQL/MariaDB de Hostinger
-- Ejecuta este archivo DESPUÉS de hostinger_mysql_schema.sql.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS career_group_careers (
  group_id CHAR(36) NOT NULL,
  career_id CHAR(36) NOT NULL,
  PRIMARY KEY (group_id, career_id),
  CONSTRAINT fk_cgc_group FOREIGN KEY (group_id) REFERENCES career_groups(id) ON DELETE CASCADE,
  CONSTRAINT fk_cgc_career FOREIGN KEY (career_id) REFERENCES careers(id) ON DELETE CASCADE
);
INSERT IGNORE INTO career_group_careers (group_id, career_id)
SELECT id, career_id FROM career_groups WHERE career_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS free_trial_settings (
  singleton TINYINT(1) NOT NULL PRIMARY KEY,
  default_class_key TEXT NULL,
  default_flashcard_deck_key TEXT NULL,
  default_clinical_topic_id CHAR(36) NULL,
  default_h5p_content_key TEXT NULL,
  default_banqueo_session_id BIGINT UNSIGNED NULL,
  default_exam_key TEXT NULL,
  default_duration_days INT NOT NULL DEFAULT 7,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
INSERT IGNORE INTO free_trial_settings (singleton) VALUES (1);

CREATE TABLE IF NOT EXISTS free_trial_accounts (
  user_id CHAR(36) NOT NULL PRIMARY KEY,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  activated_at TIMESTAMP NULL,
  expires_at TIMESTAMP NULL,
  finished_at TIMESTAMP NULL,
  disabled_at TIMESTAMP NULL,
  last_access_at TIMESTAMP NULL,
  assigned_class_key TEXT NULL,
  assigned_flashcard_deck_key TEXT NULL,
  assigned_clinical_topic_id CHAR(36) NULL,
  assigned_h5p_content_key TEXT NULL,
  assigned_banqueo_session_id BIGINT UNSIGNED NULL,
  assigned_exam_key TEXT NULL,
  started_class_key TEXT NULL,
  started_class_at TIMESTAMP NULL,
  opened_content_json JSON NOT NULL,
  admin_note TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_trial_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS login_visual_assets (
  asset_key VARCHAR(80) NOT NULL PRIMARY KEY,
  content_type VARCHAR(50) NOT NULL,
  image_data LONGBLOB NOT NULL,
  byte_size INT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS flashcard_topics (
  id CHAR(36) NOT NULL PRIMARY KEY DEFAULT (UUID()),
  career_id CHAR(36) NULL,
  thematic_area VARCHAR(120) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  audience_group_ids JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_flashcard_topic (career_id, thematic_area, name),
  CONSTRAINT fk_flashcard_topic_career FOREIGN KEY (career_id) REFERENCES careers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clinical_topics (
  id CHAR(36) NOT NULL PRIMARY KEY DEFAULT (UUID()),
  career_id CHAR(36) NULL,
  thematic_area VARCHAR(120) NOT NULL,
  name VARCHAR(200) NOT NULL,
  description TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  sort_order INT NOT NULL DEFAULT 0,
  audience_group_ids JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_clinical_topic (career_id, thematic_area, name),
  CONSTRAINT fk_clinical_topic_career FOREIGN KEY (career_id) REFERENCES careers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clinical_questions (
  id CHAR(36) NOT NULL PRIMARY KEY DEFAULT (UUID()),
  topic_id CHAR(36) NOT NULL,
  question_text TEXT NOT NULL,
  options JSON NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT NULL,
  legal_basis TEXT NULL,
  difficulty VARCHAR(20) NOT NULL DEFAULT 'Intermedio',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_clinical_question_topic FOREIGN KEY (topic_id) REFERENCES clinical_topics(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clinical_attempts (
  id CHAR(36) NOT NULL PRIMARY KEY DEFAULT (UUID()),
  student_id CHAR(36) NOT NULL,
  topic_id CHAR(36) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'in_progress',
  total_questions INT NOT NULL DEFAULT 10,
  answered_questions INT NOT NULL DEFAULT 0,
  correct_answers INT NOT NULL DEFAULT 0,
  incorrect_answers INT NOT NULL DEFAULT 0,
  timed_out_count INT NOT NULL DEFAULT 0,
  score DECIMAL(5,2) NOT NULL DEFAULT 0,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP NULL,
  duration_seconds INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_clinical_attempt_student FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_clinical_attempt_topic FOREIGN KEY (topic_id) REFERENCES clinical_topics(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS clinical_attempt_answers (
  id CHAR(36) NOT NULL PRIMARY KEY DEFAULT (UUID()),
  attempt_id CHAR(36) NOT NULL,
  question_id CHAR(36) NOT NULL,
  selected_answer TEXT NULL,
  is_correct TINYINT(1) NOT NULL DEFAULT 0,
  time_spent_seconds INT NOT NULL DEFAULT 0,
  timed_out TINYINT(1) NOT NULL DEFAULT 0,
  answered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_attempt_answer_attempt FOREIGN KEY (attempt_id) REFERENCES clinical_attempts(id) ON DELETE CASCADE,
  CONSTRAINT fk_attempt_answer_question FOREIGN KEY (question_id) REFERENCES clinical_questions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS student_clinical_history (
  id CHAR(36) NOT NULL PRIMARY KEY DEFAULT (UUID()),
  student_id CHAR(36) NOT NULL,
  question_id CHAR(36) NOT NULL,
  topic_id CHAR(36) NOT NULL,
  times_shown INT NOT NULL DEFAULT 1,
  last_shown_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_clinical_question (student_id, question_id)
);

ALTER TABLE flashcard_decks ADD COLUMN IF NOT EXISTS topic_id CHAR(36) NULL;
ALTER TABLE flashcard_decks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;
ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_career_id CHAR(36) NULL;
ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_career_ids JSON NULL;
ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_group_ids JSON NULL;
UPDATE banqueo_sessions
SET audience_career_ids = JSON_ARRAY(audience_career_id)
WHERE audience_career_id IS NOT NULL AND (audience_career_ids IS NULL OR JSON_LENGTH(audience_career_ids) = 0);

CREATE INDEX idx_cgc_career ON career_group_careers(career_id);
CREATE INDEX idx_trial_status ON free_trial_accounts(status);
CREATE INDEX idx_trial_requested ON free_trial_accounts(requested_at);
CREATE INDEX idx_flashcard_topics_career_area ON flashcard_topics(career_id, thematic_area);
CREATE INDEX idx_clinical_topics_career_area ON clinical_topics(career_id, thematic_area);
CREATE INDEX idx_clinical_questions_topic ON clinical_questions(topic_id);
CREATE INDEX idx_clinical_attempts_student ON clinical_attempts(student_id);
CREATE INDEX idx_clinical_history_student ON student_clinical_history(student_id);
