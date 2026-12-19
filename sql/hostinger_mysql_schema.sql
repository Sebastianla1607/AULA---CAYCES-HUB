-- CAYCES Premium · Esquema MySQL/MariaDB para Hostinger
-- Generado desde la versión PostgreSQL. Importar en una base vacía de Hostinger.
SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ============================================================
-- ============================================================

-- ENUMS
-- careers
CREATE TABLE IF NOT EXISTS careers (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  slug VARCHAR(100) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL UNIQUE,
  short_name VARCHAR(60) NOT NULL,
  color VARCHAR(50) DEFAULT '#10b981',
  gradient VARCHAR(120) DEFAULT 'from-emerald-500 to-teal-400',
  icon VARCHAR(50) DEFAULT 'Stethoscope',
  description VARCHAR(300) DEFAULT '',
  created_at TIMESTAMP DEFAULT NOW()
);

-- users
CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  career_id CHAR(36) REFERENCES careers(id),
  password_hash VARCHAR(255) NOT NULL,
  salt VARCHAR(64) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  activation_code VARCHAR(10),
  role VARCHAR(20) DEFAULT 'student',
  created_at TIMESTAMP DEFAULT NOW(),
  activated_at TIMESTAMP
);

-- sessions
CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token VARCHAR(128) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  expires_at TIMESTAMP
);

-- student_progress
CREATE TABLE IF NOT EXISTS student_progress (
  user_id CHAR(36) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  progress_json JSON DEFAULT (JSON_OBJECT()),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- thematic_areas
CREATE TABLE IF NOT EXISTS thematic_areas (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  code VARCHAR(10) DEFAULT '01',
  name VARCHAR(120) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description VARCHAR(500) DEFAULT '',
  display_order INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

-- classes
CREATE TABLE IF NOT EXISTS classes (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_key VARCHAR(40) NOT NULL UNIQUE,
  career_id CHAR(36) REFERENCES careers(id),
  thematic_area_id CHAR(36) REFERENCES thematic_areas(id),
  title VARCHAR(400) NOT NULL,
  lecturer VARCHAR(150),
  lecturer_photo VARCHAR(500),
  role VARCHAR(250),
  class_date VARCHAR(60),
  class_time VARCHAR(60),
  duration_minutes INT DEFAULT 0,
  thematic_area VARCHAR(150),
  segmentation VARCHAR(40) DEFAULT 'Transversal (85%)',
  status VARCHAR(20) DEFAULT 'recorded',
  video_url VARCHAR(600),
  embed_url VARCHAR(600),
  preview_thumbnail VARCHAR(600),
  attendees_count INT DEFAULT 0,
  transversal_topics JSON,
  slides_pdf_url VARCHAR(600),
  slides_pdf_name VARCHAR(200),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- class_days
CREATE TABLE IF NOT EXISTS class_days (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day_key VARCHAR(40) NOT NULL,
  day_number INT NOT NULL,
  title VARCHAR(400) NOT NULL,
  description TEXT,
  video_url VARCHAR(600),
  embed_url VARCHAR(600),
  duration_minutes INT DEFAULT 0,
  is_completed TINYINT(1) DEFAULT FALSE,
  is_locked TINYINT(1) DEFAULT FALSE,
  day_order INT DEFAULT 0,
  UNIQUE(class_id, day_number)
);

-- class_slides
CREATE TABLE IF NOT EXISTS class_slides (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day_id CHAR(36) REFERENCES class_days(id) ON DELETE CASCADE,
  slide_number INT NOT NULL,
  title VARCHAR(400) NOT NULL,
  content TEXT,
  key_takeaway TEXT,
  norm_ref VARCHAR(250)
);

-- class_chapters
CREATE TABLE IF NOT EXISTS class_chapters (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day_id CHAR(36) REFERENCES class_days(id) ON DELETE CASCADE,
  chapter_time VARCHAR(20) DEFAULT '00:00',
  seconds INT DEFAULT 0,
  title VARCHAR(300) NOT NULL,
  norm_reference VARCHAR(200),
  related_doc_key VARCHAR(60),
  chapter_order INT DEFAULT 0
);

-- class_documents
CREATE TABLE IF NOT EXISTS class_documents (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  day_id CHAR(36) REFERENCES class_days(id) ON DELETE CASCADE,
  title VARCHAR(400) NOT NULL,
  doc_code VARCHAR(100),
  doc_type VARCHAR(40) DEFAULT 'NTS',
  doc_url VARCHAR(600),
  size_label VARCHAR(30),
  doc_order INT DEFAULT 0
);

-- class_apuntes
CREATE TABLE IF NOT EXISTS class_apuntes (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_id CHAR(36) NOT NULL UNIQUE REFERENCES classes(id) ON DELETE CASCADE,
  html_content TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- class_exams
CREATE TABLE IF NOT EXISTS class_exams (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  exam_key VARCHAR(40) NOT NULL UNIQUE,
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  title VARCHAR(400) NOT NULL,
  description VARCHAR(600),
  time_limit_minutes INT DEFAULT 20,
  created_at TIMESTAMP DEFAULT NOW()
);

-- class_questions
CREATE TABLE IF NOT EXISTS class_questions (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  class_exam_id CHAR(36) NOT NULL REFERENCES class_exams(id) ON DELETE CASCADE,
  question_key VARCHAR(60) NOT NULL UNIQUE,
  q_type VARCHAR(30) DEFAULT 'multiple_choice',
  prompt TEXT NOT NULL,
  options JSON,
  correct_answer TEXT,
  ordered_steps JSON,
  legal_basis TEXT,
  explanation TEXT,
  difficulty VARCHAR(20) DEFAULT 'Basico',
  thematic_area VARCHAR(150),
  thematic_type VARCHAR(20) DEFAULT 'Transversal',
  q_order INT DEFAULT 0
);

-- class_exam_results
CREATE TABLE IF NOT EXISTS class_exam_results (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  class_exam_id CHAR(36) NOT NULL REFERENCES class_exams(id) ON DELETE CASCADE,
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  score INT DEFAULT 0,
  total_questions INT DEFAULT 0,
  correct_count INT DEFAULT 0,
  incorrect_count INT DEFAULT 0,
  unanswered_count INT DEFAULT 0,
  percentage INT DEFAULT 0,
  time_used_seconds INT DEFAULT 0,
  passed TINYINT(1) DEFAULT FALSE,
  answers_json JSON,
  started_at TIMESTAMP,
  completed_at TIMESTAMP DEFAULT NOW()
);

-- exams (globales / simulacro del día)
CREATE TABLE IF NOT EXISTS exams (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  exam_key VARCHAR(40) NOT NULL UNIQUE,
  title VARCHAR(400) NOT NULL,
  description TEXT,
  thematic_area VARCHAR(150),
  segmentation_type VARCHAR(40) DEFAULT 'Transversal (85%)',
  thematic_segment VARCHAR(40),
  time_limit_minutes INT DEFAULT 15,
  source_doc_name VARCHAR(250),
  date_created VARCHAR(60),
  status VARCHAR(20) DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT NOW()
);

-- exam_questions
CREATE TABLE IF NOT EXISTS exam_questions (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  exam_id CHAR(36) NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_key VARCHAR(60) NOT NULL UNIQUE,
  q_type VARCHAR(30) DEFAULT 'multiple_choice',
  prompt TEXT NOT NULL,
  options JSON,
  correct_answer TEXT,
  ordered_steps JSON,
  legal_basis TEXT,
  explanation TEXT,
  difficulty VARCHAR(20) DEFAULT 'Basico',
  thematic_area VARCHAR(150),
  thematic_type VARCHAR(20) DEFAULT 'Transversal',
  q_order INT DEFAULT 0
);

-- simulacro_config
CREATE TABLE IF NOT EXISTS simulacro_config (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  config_key VARCHAR(40) NOT NULL UNIQUE DEFAULT 'default',
  total_questions INT DEFAULT 100,
  time_per_question_seconds INT DEFAULT 60,
  auto_advance TINYINT(1) DEFAULT TRUE,
  must_complete_all TINYINT(1) DEFAULT TRUE,
  allow_pause TINYINT(1) DEFAULT FALSE,
  updated_at TIMESTAMP DEFAULT NOW()
);

-- simulacro_questions
CREATE TABLE IF NOT EXISTS simulacro_questions (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  question_key VARCHAR(60) NOT NULL UNIQUE,
  q_type VARCHAR(30) DEFAULT 'multiple_choice',
  prompt TEXT NOT NULL,
  options JSON,
  correct_answer TEXT,
  ordered_steps JSON,
  legal_basis TEXT,
  explanation TEXT,
  difficulty VARCHAR(20) DEFAULT 'Basico',
  thematic_area VARCHAR(150),
  thematic_type VARCHAR(20) DEFAULT 'Transversal',
  q_order INT DEFAULT 0
);

-- clinical_areas
CREATE TABLE IF NOT EXISTS clinical_areas (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  slug VARCHAR(80) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(300) DEFAULT '',
  icon VARCHAR(50) DEFAULT 'Stethoscope',
  color VARCHAR(30) DEFAULT 'emerald',
  display_order INT DEFAULT 0
);

-- clinical_batches
CREATE TABLE IF NOT EXISTS clinical_batches (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  slug VARCHAR(80) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  area_slug VARCHAR(80),
  estimated_minutes INT DEFAULT 0,
  total_cases INT DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

-- clinical_cases
CREATE TABLE IF NOT EXISTS clinical_cases (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  batch_id CHAR(36) REFERENCES clinical_batches(id) ON DELETE SET NULL,
  area_slug VARCHAR(80),
  title VARCHAR(300) NOT NULL,
  description TEXT,
  scenario TEXT,
  questions JSON,
  explanation TEXT,
  difficulty VARCHAR(20) DEFAULT 'Intermedio',
  thematic_area VARCHAR(150),
  estimated_minutes INT DEFAULT 5,
  created_at TIMESTAMP DEFAULT NOW()
);

-- library_items
CREATE TABLE IF NOT EXISTS library_items (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  library_key VARCHAR(40) NOT NULL UNIQUE,
  title VARCHAR(400) NOT NULL,
  description TEXT,
  category VARCHAR(80) DEFAULT 'Guía',
  type VARCHAR(40) DEFAULT 'PDF',
  url VARCHAR(600),
  uploaded_at VARCHAR(60),
  thematic_area VARCHAR(150),
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMP DEFAULT NOW()
);

-- h5p_contents
CREATE TABLE IF NOT EXISTS h5p_contents (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  content_key VARCHAR(40) NOT NULL UNIQUE,
  title VARCHAR(300) NOT NULL,
  description TEXT,
  type VARCHAR(60) DEFAULT 'interactive',
  thumbnail_url VARCHAR(600),
  estimated_minutes INT DEFAULT 5,
  created_at_label VARCHAR(60),
  status VARCHAR(20) DEFAULT 'active'
);

-- flashcard_decks
CREATE TABLE IF NOT EXISTS flashcard_decks (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  deck_key VARCHAR(40) NOT NULL UNIQUE,
  title VARCHAR(300) NOT NULL,
  description TEXT,
  total_cards INT DEFAULT 0,
  review_count INT DEFAULT 0,
  due_date VARCHAR(60),
  category VARCHAR(80),
  created_at TIMESTAMP DEFAULT NOW()
);

-- flashcard_cards
CREATE TABLE IF NOT EXISTS flashcard_cards (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  deck_id CHAR(36) NOT NULL REFERENCES flashcard_decks(id) ON DELETE CASCADE,
  card_key VARCHAR(60) NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  extra TEXT,
  difficulty VARCHAR(20) DEFAULT 'Intermedio',
  card_order INT DEFAULT 0
);

-- admin_uploads
CREATE TABLE IF NOT EXISTS admin_uploads (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  file_key VARCHAR(60) NOT NULL UNIQUE,
  file_name VARCHAR(300) NOT NULL,
  file_type VARCHAR(40) DEFAULT 'file',
  category VARCHAR(80),
  target_tab VARCHAR(40) DEFAULT 'biblioteca',
  url VARCHAR(600),
  size_label VARCHAR(30),
  uploaded_by CHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

-- student_notifications
CREATE TABLE IF NOT EXISTS student_notifications (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(20) DEFAULT 'system',
  title VARCHAR(200) NOT NULL,
  message VARCHAR(500) DEFAULT '',
  is_read TINYINT(1) DEFAULT FALSE,
  target_tab VARCHAR(40),
  created_at TIMESTAMP DEFAULT NOW()
);

-- dashboard_areas
CREATE TABLE IF NOT EXISTS dashboard_areas (
  id SERIAL PRIMARY KEY,
  code VARCHAR(10) DEFAULT '01',
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description VARCHAR(500) DEFAULT '',
  image_url VARCHAR(500),
  gif_url VARCHAR(500),
  icon VARCHAR(50) DEFAULT 'Layers',
  color VARCHAR(30) DEFAULT 'emerald',
  accent_bg VARCHAR(120) DEFAULT 'bg-emerald-50 border-emerald-200',
  display_order INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active'
);

-- dashboard_modules
CREATE TABLE IF NOT EXISTS dashboard_modules (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(300) DEFAULT '',
  icon VARCHAR(50) DEFAULT 'Layers',
  image_url VARCHAR(500),
  color VARCHAR(30) DEFAULT 'emerald',
  accent_bg VARCHAR(120) DEFAULT 'bg-emerald-50 text-emerald-700 border-emerald-200',
  count_label VARCHAR(80) DEFAULT 'actividades',
  target_tab VARCHAR(40) DEFAULT 'classes',
  display_order INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active'
);

-- dashboard_banner
CREATE TABLE IF NOT EXISTS dashboard_banner (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) DEFAULT 'ENCAPS / SERUMS 2026',
  subtitle VARCHAR(300) DEFAULT '',
  image_url VARCHAR(500),
  cta_label VARCHAR(80),
  cta_target VARCHAR(40),
  status VARCHAR(20) DEFAULT 'active'
);

-- dashboard_messages
CREATE TABLE IF NOT EXISTS dashboard_messages (
  id SERIAL PRIMARY KEY,
  message_key VARCHAR(40) NOT NULL UNIQUE,
  content VARCHAR(500) DEFAULT ''
);

-- next_activity
CREATE TABLE IF NOT EXISTS next_activity (
  id SERIAL PRIMARY KEY,
  activity_type VARCHAR(20) DEFAULT 'banqueo',
  title VARCHAR(150) NOT NULL,
  schedule_text VARCHAR(120),
  schedule_at TIMESTAMP,
  description VARCHAR(300) DEFAULT '',
  icon VARCHAR(50) DEFAULT 'Flame',
  target_tab VARCHAR(40) DEFAULT 'banqueo',
  status VARCHAR(20) DEFAULT 'active'
);

-- recommended_activities
CREATE TABLE IF NOT EXISTS recommended_activities (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  description VARCHAR(400) DEFAULT '',
  reason VARCHAR(120) DEFAULT '',
  icon VARCHAR(50) DEFAULT 'Lightbulb',
  target_tab VARCHAR(40) DEFAULT 'flashcards',
  display_order INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active'
);

-- quick_access
CREATE TABLE IF NOT EXISTS quick_access (
  id SERIAL PRIMARY KEY,
  label VARCHAR(80) NOT NULL,
  icon VARCHAR(50) DEFAULT 'Layers',
  target_tab VARCHAR(40) DEFAULT 'classes',
  display_order INT DEFAULT 0,
  status VARCHAR(20) DEFAULT 'active'
);

-- audit_log
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id CHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity VARCHAR(60),
  entity_id VARCHAR(120),
  meta_json JSON,
  ip VARCHAR(64),
  created_at TIMESTAMP DEFAULT NOW()
);

-- career_groups
CREATE TABLE IF NOT EXISTS career_groups (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  career_id CHAR(36) NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  description VARCHAR(500) DEFAULT '',
  status VARCHAR(20) DEFAULT 'active',
  start_date DATE,
  end_date DATE,
  image_url VARCHAR(600),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(career_id, name)
);

-- user_groups
CREATE TABLE IF NOT EXISTS user_groups (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  user_id CHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id CHAR(36) NOT NULL REFERENCES career_groups(id) ON DELETE CASCADE,
  is_current TINYINT(1) DEFAULT TRUE,
  assigned_at TIMESTAMP DEFAULT NOW(),
  ended_at TIMESTAMP,
  UNIQUE(user_id, group_id)
);

-- group_class_access
CREATE TABLE IF NOT EXISTS group_class_access (
  id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  group_id CHAR(36) NOT NULL REFERENCES career_groups(id) ON DELETE CASCADE,
  class_id CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  can_video TINYINT(1) DEFAULT TRUE,
  can_slides TINYINT(1) DEFAULT TRUE,
  can_apuntes TINYINT(1) DEFAULT TRUE,
  can_base_legal TINYINT(1) DEFAULT TRUE,
  can_exam TINYINT(1) DEFAULT TRUE,
  granted_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(group_id, class_id)
);

-- teachers (docentes del sistema)
CREATE TABLE IF NOT EXISTS teachers (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name        TEXT        NOT NULL,
  specialty   TEXT        NOT NULL DEFAULT '',
  avatar_url  TEXT        NOT NULL DEFAULT '',
  bio         TEXT        NOT NULL DEFAULT '',
  status      TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- class_career_access (visibilidad de clases por carrera; sin filas = todos la ven)
-- Si existe una versión vieja con columnas numéricas (BIGINT) se reconstruye sola.
CREATE TABLE IF NOT EXISTS class_career_access (
  id         BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  class_id   CHAR(36) NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  career_id  CHAR(36) NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
  UNIQUE (class_id, career_id)
);

-- banqueo_sessions (sesiones de video del Banqueo)
CREATE TABLE IF NOT EXISTS banqueo_sessions (
  id                BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title             TEXT        NOT NULL,
  description       TEXT        NOT NULL DEFAULT '',
  tag               TEXT        NOT NULL DEFAULT '',
  video_url         TEXT        NOT NULL DEFAULT '',
  poster_url        TEXT        NOT NULL DEFAULT '',
  duration_minutes  INTEGER     NOT NULL DEFAULT 0,
  lecturer          TEXT        NOT NULL DEFAULT '',
  lecturer_role     TEXT        NOT NULL DEFAULT '',
  topic_label       TEXT        NOT NULL DEFAULT '',
  apuntes_json      TEXT        NOT NULL DEFAULT (JSON_ARRAY()),
  base_legal_json   TEXT        NOT NULL DEFAULT (JSON_ARRAY()),
  sort_order        INTEGER     NOT NULL DEFAULT 0,
  status            TEXT        NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'hidden')),
  created_at        TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMP NOT NULL DEFAULT NOW()
);

-- ============================================================
-- VISIBILIDAD POR GRUPO (audience): NULL = visible para TODOS.
-- Se aplica a: simulacros, biblioteca, H5P y banqueo.
-- ============================================================
ALTER TABLE exams ADD COLUMN IF NOT EXISTS audience_group_id
  CHAR(36) REFERENCES career_groups(id) ON DELETE SET NULL;
ALTER TABLE library_items ADD COLUMN IF NOT EXISTS audience_group_id
  CHAR(36) REFERENCES career_groups(id) ON DELETE SET NULL;
ALTER TABLE h5p_contents ADD COLUMN IF NOT EXISTS audience_group_id
  CHAR(36) REFERENCES career_groups(id) ON DELETE SET NULL;
ALTER TABLE h5p_contents ADD COLUMN IF NOT EXISTS content_url TEXT;
ALTER TABLE banqueo_sessions ADD COLUMN IF NOT EXISTS audience_group_id
  CHAR(36) REFERENCES career_groups(id) ON DELETE SET NULL;

-- ÍNDICES
CREATE INDEX idx_users_career ON users(career_id);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);
CREATE INDEX idx_classes_thematic ON classes(thematic_area);
CREATE INDEX idx_class_days_class ON class_days(class_id);
CREATE INDEX idx_class_slides_class ON class_slides(class_id);
CREATE INDEX idx_class_docs_class ON class_documents(class_id);
CREATE INDEX idx_class_exams_class ON class_exams(class_id);
CREATE INDEX idx_class_q_exam ON class_questions(class_exam_id);
CREATE INDEX idx_gca_group ON group_class_access(group_id);
CREATE INDEX idx_gca_class ON group_class_access(class_id);
CREATE INDEX idx_user_groups_user ON user_groups(user_id);
CREATE INDEX idx_user_groups_group ON user_groups(group_id);
CREATE INDEX idx_audit_action ON audit_log(action);
CREATE INDEX idx_audit_created ON audit_log(created_at DESC);
CREATE INDEX idx_teachers_status ON teachers(status);
CREATE INDEX idx_class_career_class ON class_career_access(class_id);
CREATE INDEX idx_class_career_career ON class_career_access(career_id);
CREATE INDEX idx_banqueo_sessions_order ON banqueo_sessions(sort_order ASC, id ASC);
CREATE INDEX idx_banqueo_sessions_status ON banqueo_sessions(status);
CREATE INDEX idx_banqueo_audience ON banqueo_sessions(audience_group_id);
CREATE INDEX idx_exams_audience ON exams(audience_group_id);
CREATE INDEX idx_library_audience ON library_items(audience_group_id);
CREATE INDEX idx_h5p_audience ON h5p_contents(audience_group_id);

-- ============================================================
-- SEED: 10 CARRERAS
-- ============================================================
INSERT IGNORE INTO careers (slug, name, short_name, icon, description) VALUES
('enfermeria', 'Enfermería', 'Enfermería', 'HeartPulse', 'Cuidado integral y prevención de la salud'),
('odontologia', 'Odontología', 'Odontología', 'Smile', 'Salud oral y estomatológica'),
('obstetricia', 'Obstetricia', 'Obstetricia', 'Baby', 'Salud materna y neonatal'),
('farmacia-bioquimica', 'Farmacia y Bioquímica', 'Farmacia y Bioquímica', 'Pill', 'Farmacoterapia, PRM y bioquímica'),
('biologia', 'Biología', 'Biología', 'Dna', 'Ciencias biológicas y laboratorio'),
('nutricion', 'Nutrición', 'Nutrición', 'Apple', 'Nutrición clínica y salud alimentaria'),
('tecnologia-medica', 'Tecnología Médica', 'Tec. Médica', 'Microscope', 'Laboratorio, imágenes y terapia'),
('medicina', 'Medicina', 'Medicina', 'Stethoscope', 'Medicina general y especialidades'),
('trabajo-social', 'Trabajo Social', 'Trabajo Social', 'HandHeart', 'Salud pública e intervención social'),
('psicologia', 'Psicología', 'Psicología', 'Brain', 'Salud mental y comportamiento humano')
;

-- ============================================================
-- SEED: 7 ÁREAS TEMÁTICAS
-- ============================================================
INSERT IGNORE INTO thematic_areas (code, name, slug, description, display_order) VALUES
('01', 'Salud Pública', 'salud-publica', 'Esquema de vacunación, cadena de frío, epidemiología.', 1),
('02', 'Gestión de Servicios de Salud', 'gestion-servicios', 'Categorización IPRESS, SIS, REFCON.', 2),
('03', 'Cuidado y Prevención de la Salud', 'cuidado-prevencion', 'CRED, anemia, dengue, tuberculosis.', 3),
('04', 'Ética e Interculturalidad', 'etica-interculturalidad', 'Parto vertical, consentimiento informado.', 4),
('05', 'Investigación', 'investigacion', 'Bioestadística, ASIS Local.', 5),
('06', 'Farmacoterapéutica y PRM', 'farmacoterapeutica-prm', 'III Consenso de Granada, PRM y RNM.', 6),
('07', 'Procedimientos Clínicos y Guías', 'procedimientos-clinicos', 'Guías de práctica clínica del primer nivel.', 7)
;

-- ============================================================
-- SEED: CONFIG SIMULACRO
-- ============================================================
INSERT IGNORE INTO simulacro_config (config_key, total_questions, time_per_question_seconds, auto_advance, must_complete_all, allow_pause)
VALUES ('default', 100, 60, TRUE, TRUE, FALSE)
ON DUPLICATE KEY UPDATE total_questions = VALUES(total_questions);

-- ============================================================
-- SEED: CMS DASHBOARD
-- ============================================================
INSERT INTO dashboard_areas (code, name, slug, description, image_url, icon, color, accent_bg, display_order) VALUES
('01', 'Salud Pública', 'salud-publica', 'Domina los principales contenidos de salud pública evaluados en el examen.', 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982', 'Activity', 'emerald', 'bg-emerald-50 border-emerald-200', 1),
('02', 'Gestión de Servicios de Salud', 'gestion-servicios', 'Categorización IPRESS, SIS, REFCON y gestión territorial del primer nivel.', 'https://images.unsplash.com/photo-1504868584819-f8e8b4b6d7e3', 'Layers', 'blue', 'bg-blue-50 border-blue-200', 2),
('03', 'Cuidado Integral de la Salud', 'cuidado-integral', 'Manejo de Dengue, Tuberculosis, Anemia, CRED y salud materna en IPRESS.', 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d', 'HeartPulse', 'cyan', 'bg-cyan-50 border-cyan-200', 3),
('04', 'Ética e Interculturalidad', 'etica-interculturalidad', 'Parto vertical, consentimiento informado y derechos del paciente.', 'https://images.unsplash.com/photo-1527613426441-4da17471b66d', 'ShieldCheck', 'amber', 'bg-amber-50 border-amber-200', 4),
('05', 'Investigación', 'investigacion', 'Bioestadística, metodología ASIS Local y priorización de problemas de salud.', 'https://images.unsplash.com/photo-1576086213369-97a306d36557', 'FileSpreadsheet', 'indigo', 'bg-indigo-50 border-indigo-200', 5)
;

INSERT IGNORE INTO dashboard_modules (name, slug, description, icon, color, accent_bg, count_label, target_tab, display_order) VALUES
('Clases', 'clases', 'Aprende con nuestras clases y videoteca.', 'Video', 'emerald', 'bg-emerald-50 text-emerald-700 border-emerald-200', 'clases completadas', 'classes', 1),
('Flashcards', 'flashcards', 'Repasa y memoriza conceptos clave.', 'Layers3', 'amber', 'bg-amber-50 text-amber-700 border-amber-200', 'tarjetas revisadas', 'flashcards', 2),
('Casos Clínicos', 'casos-clinicos', 'Aplica tus conocimientos resolviendo casos.', 'Stethoscope', 'rose', 'bg-rose-50 text-rose-700 border-rose-200', 'casos resueltos', 'casos', 3),
('Biblioteca', 'biblioteca', 'Consulta normas, guías y bibliografía.', 'Library', 'blue', 'bg-blue-50 text-blue-700 border-blue-200', 'recursos disponibles', 'biblioteca', 4),
('Banqueo', 'banqueo', 'Entrena con preguntas y sesiones especiales.', 'Flame', 'orange', 'bg-orange-50 text-orange-700 border-orange-200', 'banqueos completados', 'banqueo', 5),
('Aprende Jugando', 'aprende-jugando', 'Refuerza lo aprendido con actividades interactivas.', 'Gamepad2', 'purple', 'bg-purple-50 text-purple-700 border-purple-200', 'actividades completadas', 'h5p', 6)
;

INSERT IGNORE INTO dashboard_banner (title, subtitle, cta_label, cta_target)
SELECT 'ENCAPS / SERUMS 2026', 'Tu centro de operaciones para conseguir tu plaza.', 'Ir a clases', 'classes'
WHERE NOT EXISTS (SELECT 1 FROM dashboard_banner);

INSERT INTO dashboard_messages (message_key, content) VALUES
('welcome_phrase', 'Continúa con tu preparación para SERUMS'),
('motivational_phrase', 'Cada sesión te acerca un paso más a tu plaza.'),
('special_message', '¡El próximo jueves es Banqueo de temas transversales!')
;

INSERT IGNORE INTO next_activity (activity_type, title, schedule_text, description, icon, target_tab)
SELECT 'banqueo', 'Jueves de Banqueo', 'Hoy — 8:00 p.m.', 'Repaso estratégico: temas transversales', 'Flame', 'banqueo'
WHERE NOT EXISTS (SELECT 1 FROM next_activity);

INSERT INTO quick_access (label, icon, target_tab, display_order)
SELECT * FROM (VALUES
  ('Ver Biblioteca', 'Library', 'biblioteca', 1),
  ('Próximo Banqueo', 'Flame', 'banqueo', 2),
  ('Repasar Flashcards', 'Layers3', 'flashcards', 3),
  ('Resolver Caso Clínico', 'Stethoscope', 'casos', 4),
  ('Jugar ahora', 'Gamepad2', 'h5p', 5)
) AS v(label, icon, target_tab, display_order)
WHERE NOT EXISTS (SELECT 1 FROM quick_access);

-- ============================================================
-- SEED: ADMIN BOOTSTRAP
-- Password: Admin123!  → scrypt hash + salt hex
-- ============================================================
INSERT INTO users (full_name, email, phone, career_id, password_hash, salt, status, role, activated_at)
VALUES ('Administrador ENCAPS', 'admin@aula.com', '999111222',
  (SELECT id FROM careers WHERE slug = 'medicina' LIMIT 1),
  'c8b1c021d79493886caae5fca02234241090f0369241a5c49d6cf73a2904ad54ee97e2e0957d8e7aacc2f8ac4127c8d8e024b3eca4e50a35ac114cb7a4c9e0f0',
  '0ef0afbf3df7e2e2d691883be4e4e3ec', 'active', 'admin', NOW())
;


-- ============================================================
-- MIGRACIÓN IA REMOVIDA: retarget de accesos que apuntaban al generador
-- ============================================================
UPDATE dashboard_modules SET target_tab='banqueo' WHERE target_tab='generator';
UPDATE next_activity SET target_tab='banqueo' WHERE target_tab='generator';
UPDATE quick_access SET target_tab='banqueo' WHERE target_tab='generator';
UPDATE recommended_activities SET target_tab='banqueo' WHERE target_tab='generator';

-- ============================================================
-- FIN DEL SCRIPT SUPABASE
-- ============================================================