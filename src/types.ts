export type ThematicArea =
  | "Salud Pública"
  | "Gestión de Servicios de Salud"
  | "Cuidado Integral de la Salud"
  | "Ética e Interculturalidad"
  | "Investigación"
  | "Farmacoterapéutica y PRM"
  | "Procedimientos Clínicos y Guías";

export type ThematicSegment = "Transversal (85%)" | "Específico (15%)" | "Todos";

export type ContentSegmentation = "Transversal (85%)" | "Específico (15%)";

export type QuestionType = "multiple_choice" | "true_false" | "drag_drop_order";

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: string[];
  correctAnswer?: string;
  orderedSteps?: string[];
  legalBasis: string;
  explanation: string;
  difficulty: "Basico" | "Intermedio" | "Avanzado";
  thematicArea: ThematicArea;
  thematicType?: "Transversal" | "Específico";
  userSelectedAnswer?: string;
  userOrderedSteps?: string[];
  isCorrect?: boolean;
  isFlagged?: boolean;
}

export interface Exam {
  id: string;
  title: string;
  description: string;
  thematicArea: ThematicArea;
  segmentationType: ContentSegmentation;
  thematicSegment?: ThematicSegment;
  questions: Question[];
  timeLimitMinutes: number;
  totalScore?: number;
  percentageScore?: number;
  passed?: boolean;
  completedAt?: string;
  dateCreated: string;
  sourceDocName?: string;
  sourceFiles?: string[];
  sourceDriveLinks?: string[];
  status?: "pending" | "completed";
  bestScore?: number;
}

// Simulacro ENCAPS - 100 preguntas, 1 min/pregunta, auto-avance
export interface SimulacroConfig {
  totalQuestions: number;           // 100
  timePerQuestionSeconds: number;   // 60
  autoAdvance: boolean;             // true
  mustCompleteAll: boolean;         // true - no salir hasta completar
  allowPause: boolean;              // false
}

export interface SimulacroQuestionResult {
  questionId: string;
  prompt: string;
  userAnswer: string | null;
  correctAnswer: string;
  isCorrect: boolean;
  timeSpentSeconds: number;
  explanation: string;
  legalBasis: string;
  thematicArea: ThematicArea;
}

export interface SimulacroResult {
  examId: string;
  title: string;
  score: number;
  correctCount: number;
  incorrectCount: number;
  percentage: number;
  totalTimeSeconds: number;
  completedAt: string;
  questionResults: SimulacroQuestionResult[];
}

export interface SlideItem {
  slideNumber: number;
  title: string;
  content: string;
  keyTakeaway: string;
  normRef: string;
}

export interface VideoChapter {
  time: string;
  seconds: number;
  title: string;
  normReference: string;
  relatedDocId?: string;
}

export interface AttachedDoc {
  title: string;
  code: string;
  type: "PDF" | "NTS" | "Ley" | "Directiva";
  url: string;
  size: string;
}

// ============= NEW TYPES =============

// Transversal Topics (5 topics shown when entering Clases)
export interface TransversalTopic {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  bgColor: string;
  progress: number;
  totalClasses: number;
  completedClasses: number;
  thematicArea: ThematicArea;
}

// Class Days (Día 1, Día 2, etc.) for each class
export interface ClassDay {
  id: string;
  classId: string;
  dayNumber: number;
  title: string;
  description: string;
  videoUrl?: string;
  embedUrl?: string;
  durationMinutes: number;
  slides: SlideItem[];
  chapters: VideoChapter[];
  documents: AttachedDoc[];
  isCompleted: boolean;
  isLocked: boolean;
  order: number;
}

// Flashcards — NUEVO SISTEMA (sin GIFT)
export interface Flashcard {
  id: string;
  deckId: string;
  cardOrder: number;
  // Imagen
  imageUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  imageFit: "contain" | "cover";
  imageAlt?: string;
  // Pregunta y respuesta
  question: string;
  correctAnswer: string;
  // Retroalimentación
  explanation?: string;
  // Metadata
  difficulty: "Basico" | "Intermedio" | "Avanzado";
  tags: string[];
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
  // Backward compatibility
  front?: string;
  back?: string;
  thematicArea?: string;
  segmentation?: string;
  timesReviewed?: number;
  lastReviewed?: string;
  easeFactor?: number;
  interval?: number;
  dueDate?: string;
}

export interface FlashcardDeck {
  id: string;
  deckKey: string;
  topicId: string;
  title: string;
  description?: string;
  category: string;
  totalCards: number;
  reviewCount: number;
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
  // Backward compatibility
  name?: string;
  cards?: Flashcard[];
  masteredCards?: number;
  color?: string;
  icon?: string;
  topicName?: string;
}

export interface FlashcardTopic {
  id: string;
  careerId: string;
  careerName: string;
  thematicArea: string;
  name: string;
  description?: string;
  sortOrder: number;
  status: "active" | "inactive";
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardAttempt {
  id: string;
  studentId: string;
  topicId?: string;
  deckId?: string;
  status: "in_progress" | "completed";
  totalCards: number;
  studiedCards: number;
  correctCount: number;
  incorrectCount: number;
  startedAt: string;
  finishedAt?: string;
  durationSeconds: number;
}

export interface FlashcardAnswer {
  id: string;
  attemptId: string;
  flashcardId: string;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  timeSpentSeconds: number;
  answeredAt: string;
}

export interface FlashcardProgress {
  studentId: string;
  flashcardId: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  dueDate: string;
  lastReviewed?: string;
  timesReviewed: number;
}

// Clinical Cases
export interface ClinicalCase {
  id: string;
  title: string;
  description: string;
  thematicArea: ThematicArea;
  segmentation: ContentSegmentation;
  difficulty: "Basico" | "Intermedio" | "Avanzado";
  patientInfo: {
    age: number;
    gender: "M" | "F";
    chiefComplaint: string;
    history: string;
    vitalSigns?: Record<string, string>;
  };
  steps: ClinicalCaseStep[];
  finalDiagnosis: string;
  treatment: string;
  legalBasis: string[];
  learningObjectives: string[];
  estimatedMinutes: number;
  isCompleted: boolean;
  score?: number;
  attempts: number;
}

export interface ClinicalCaseStep {
  id: string;
  order: number;
  type: "question" | "decision" | "information" | "video" | "document";
  title: string;
  content: string;
  question?: string;
  options?: string[];
  correctAnswer?: string;
  explanation?: string;
  legalBasis?: string;
  videoUrl?: string;
  documentId?: string;
  points: number;
}

// Áreas académicas de Casos Clínicos (editables desde el panel de administración)
export interface ClinicalArea {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
}

// Pregunta de un lote de casos clínicos
export interface ClinicalBatchQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  legalBasis?: string;
}

// Lote de casos clínicos (10 preguntas por lote, subidos desde el panel)
export interface ClinicalBatch {
  id: string;
  areaId: string;
  title: string;
  description: string;
  timePerQuestionSeconds: number;
  questions: ClinicalBatchQuestion[];
}

// ===== NUEVO SISTEMA: Carrera → Área → Tema → Preguntas =====
export interface ClinicalTopic {
  id: string;
  careerId: string;
  careerName: string;
  thematicArea: string;
  name: string;
  description: string;
  sortOrder: number;
  status: string;
  questionCount?: number;
}

export interface ClinicalQuestion {
  id: string;
  topicId: string;
  questionText: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
  legalBasis: string;
  difficulty: string;
  status: string;
}

export interface ClinicalAttempt {
  attemptId: string;
  topicName: string;
  thematicArea: string;
  totalQuestions: number;
  questions: ClinicalQuestion[];
  startedAt: string;
}

export interface ClinicalAnswerResult {
  correctAnswer: string;
  explanation: string;
  legalBasis: string;
  isCorrect: boolean;
  timedOut: boolean;
}

export interface ClinicalAttemptResult {
  attemptId: string;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  timedOutCount: number;
  score: number;
  durationSeconds: number;
}

export interface ClinicalTopicStats {
  attempts: number;
  bestScore: number;
  totalCorrect: number;
  totalAnswered: number;
  questionsSeen: number;
  totalQuestions: number;
  availableQuestions: number;
}

// Biblioteca / Library
export interface LibraryItem {
  id: string;
  title: string;
  type: "document" | "video" | "audio" | "link" | "h5p";
  thematicArea: ThematicArea;
  segmentation: ContentSegmentation;
  description: string;
  tags: string[];
  fileUrl?: string;
  fileSize?: string;
  fileName?: string;
  mimeType?: string;
  driveUrl?: string;
  h5pContent?: any; // H5P content JSON
  thumbnailUrl?: string;
  uploadedBy: string;
  uploadedAt: string;
  downloads: number;
  views: number;
  isPublic: boolean;
  isFavorite: boolean;
  trialLocked?: boolean;
}

// H5P / Aprendizaje Juego
export interface H5PContent {
  id: string;
  title: string;
  description: string;
  type: string; // "video_interactive" | "quiz" | "arrastra_y_suelta" | etc.
  thumbnailUrl?: string;
  estimatedMinutes: number;
  createdAt: string;
  status: string;
  contentUrl: string; // URL del juego/video (YouTube, Vimeo, iframe embed, etc.)
  trialLocked?: boolean;
}

// Admin Panel
export interface AdminUploadItem {
  id: string;
  title: string;
  type: "class" | "document" | "video" | "h5p" | "flashcard" | "clinical_case" | "exam";
  status: "draft" | "published" | "archived";
  thematicArea: ThematicArea;
  segmentation: ContentSegmentation;
  description: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: string;
  metadata?: Record<string, any>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  totalClasses: number;
  totalDocuments: number;
  totalExams: number;
  totalFlashcards: number;
  totalClinicalCases: number;
  totalH5P: number;
  totalViews: number;
  totalDownloads: number;
}

// ============= EXISTING TYPES (EXTENDED) =============

export interface ClassItem {
  id: string;
  title: string;
  lecturer: string;
  lecturerPhoto?: string;
  role: string;
  date: string;
  time: string;
  durationMinutes: number;
  thematicArea: ThematicArea;
  segmentation: ContentSegmentation;
  status: "live" | "upcoming" | "recorded";
  videoUrl?: string;
  embedUrl?: string;
  previewThumbnail: string;
  slides: SlideItem[];
  chapters: VideoChapter[];
  documents: AttachedDoc[];
  attendeesCount: number;
  // NEW: Days structure
  days: ClassDay[];
  // Transversal topics this class covers
  transversalTopics: string[]; // IDs of TransversalTopic
  // ===== Recursos administrables por clase (CPanel) =====
  slidesPdfUrl?: string;            // PDF de diapositivas de la clase
  slidesPdfName?: string;           // Nombre amigable del PDF
  apuntes?: string;                 // Apuntes de la clase (HTML enriquecido)
  baseLegal?: AttachedDoc[];        // Base legal propia de la clase (si existe, prevalece sobre documents)
  classExam?: ClassExam;            // Primer examen visible (compatibilidad)
  classExams?: ClassExam[];         // Todos los exámenes visibles para el alumno (transversal + su carrera)
  section?: "videoteca" | "mis_clases"; // Videoteca (videos IA) o Mis clases (clases de docentes)
}

// Examen vinculado exclusivamente a una clase (20 preguntas, 1 min c/u = 20 min total)
export interface ClassExam {
  id: string;
  classId: string;
  title: string;
  description: string;
  timeLimitMinutes: number; // 20 (20 preguntas × 1 min)
  questions: Question[];
  careerId?: string | null; // null = transversal (todas las carreras)
}

// Resultado de un intento del examen de una clase
export interface ClassExamResult {
  classExamId: string;
  classId: string;
  className: string;
  score: number;               // correctas
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  percentage: number;
  timeUsedSeconds: number;
  passed: boolean;
  completedAt: string;
  questionResults: SimulacroQuestionResult[];
}

export interface MaterialDocument {
  id: string;
  title: string;
  code: string;
  officialIssuer: string;
  year: number;
  thematicArea: ThematicArea;
  segmentation: ContentSegmentation;
  summary: string;
  keyArticles: string[];
  pages: number;
  downloadSize: string;
  tags: string[];
  fullTextSnippet: string;
  isFavorite?: boolean;
  downloadsCount?: number;
  driveUrl?: string;
  driveLink?: string;
  sourceType?: "drive" | "upload" | "minsa_official";
}

export interface AreaProgress {
  area: ThematicArea;
  segmentation: ContentSegmentation;
  progressPercent: number;
  masteredCount: number;
  totalCount: number;
  color: string;
}

export interface PerformanceMetrics {
  overallAverage: number;
  totalSimulations: number;
  hoursStudied: number;
  streakDays: number;
  targetExamDate: string;
  transversalMastery: number;
  specificMastery: number;
  areaProgress: AreaProgress[];
}

// ============================================================
// DASHBOARD PRINCIPAL (CMS-ready)
// ============================================================

// 5 Bloques temáticos (cards grandes del panel principal)
export interface AreaCard {
  id: string;
  code: string; // "01" ... "05"
  name: string;
  description: string;
  imageUrl?: string;
  gifUrl?: string;
  icon: string;
  color: string; // color principal para acentos
  accentBg: string; // clase tailwind para fondo
  order: number;
  status: "active" | "inactive";
  progress: number; // % calculado automáticamente
  totalContents: number;
  completedContents: number;
  pendingContents: number;
  state: "en-progreso" | "pendiente" | "completado";
  lastActivity?: string; // "hace 2 horas"
  thematicArea: ThematicArea;
}

// Módulos de entrenamiento (Sección 2)
export interface StudyModuleCard {
  id: string;
  name: string;
  description: string;
  icon: string;
  imageUrl?: string;
  color: string;
  accentBg: string;
  order: number;
  status: "active" | "inactive";
  countLabel: string; // "24/40 clases", "180 revisadas"
  count: number;
  total?: number;
  targetTab: string; // tab al que navega
}

// Banner principal
export interface DashboardBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaTarget?: string;
  status: "active" | "inactive";
}

// Mensajes dinámicos del panel
export interface DashboardMessages {
  welcomePhrase: string;
  motivationalPhrase: string;
  specialMessage?: string;
}

// "Continúa donde te quedaste"
export interface ContinueActivity {
  id: string;
  type: "class" | "flashcard" | "clinical_case" | "exam" | "h5p";
  title: string;
  subtitle: string; // área temática
  progressPercent: number;
  icon: string;
  targetTab: string;
  actionLabel: string;
}

// Próxima actividad
export interface NextActivity {
  id: string;
  type: "banqueo" | "class" | "exam" | "event";
  title: string;
  schedule: string; // "Hoy — 8:00 p.m."
  description: string;
  icon: string;
  targetTab: string;
}

// Recomendado para ti
export interface RecommendedActivity {
  id: string;
  title: string;
  description: string;
  icon: string;
  targetTab: string;
  reason: string; // "18 flashcards pendientes"
}

// Accesos rápidos
export interface QuickAccess {
  id: string;
  label: string;
  icon: string;
  targetTab: string;
  display_order?: number;
}

// ============================================================
// SISTEMA DE GRUPOS (producción)
// CARRERA → GRUPO → ÁREA → CLASE → RECURSOS
// Una clase existe UNA sola vez; los grupos acceden vía relaciones.
// ============================================================

export interface GroupItem {
  id: number;
  careerId: string;
  careerName?: string;
  name: string;
  description: string;
  status: "active" | "inactive";
  startDate: string | null;
  endDate: string | null;
  imageUrl: string | null;
  studentsCount?: number;
}

export interface GroupAccessFlags {
  canVideo: boolean;
  canSlides: boolean;
  canApuntes: boolean;
  canBaseLegal: boolean;
  canExam: boolean;
}

export interface GroupClassAccessRow extends GroupAccessFlags {
  classId: number;
  classKey: string;
  title: string;
  thematicArea: string;
}

export interface CatalogThematicArea {
  id: number;
  name: string;
  slug: string;
  icon: string;
  color: string;
  displayOrder: number;
}

export interface SimulacroInfo {
  totalQuestions: number;
  timePerQuestionSeconds: number;
  autoAdvance: boolean;
  mustCompleteAll: boolean;
  allowPause: boolean;
  questions: Question[];
}

// Payload único que construye el aula del alumno según su GRUPO
export interface BootstrapPayload {
  group: GroupItem | null;
  thematicAreas: CatalogThematicArea[];
  classes: ClassItem[];
  exams: Exam[];
  simulacro: SimulacroInfo | null;
  documents: MaterialDocument[];
  transversalTopics: TransversalTopic[];
  flashcardDecks: FlashcardDeck[];
  clinicalCases: ClinicalCase[];
  clinicalAreas: ClinicalArea[];
  clinicalBatches: ClinicalBatch[];
  libraryItems: LibraryItem[];
  h5pContents: H5PContent[];
  areaCards: AreaCard[];
  studyModules: StudyModuleCard[];
  banner: DashboardBanner | null;
  messages: DashboardMessages | null;
  continueActivities: ContinueActivity[];
  nextActivity: NextActivity | null;
  recommendedActivities: RecommendedActivity[];
  quickAccess: QuickAccess[];
}

// ============================================================
// PROGRESO POR ALUMNO (persistido por usuario)
// ============================================================

export interface ClassDayProgress {
  dayId: string;
  positionSeconds: number;
  isCompleted: boolean;
  updatedAt: string;
}

export interface StudentExamResult {
  examId: string;
  title: string;
  thematicArea: ThematicArea;
  percentage: number;
  score: number;
  passed: boolean;
  completedAt: string;
}

export interface StudentQuestionStat {
  questionId: string;
  attempts: number;
  correct: number;
  incorrect: number;
  thematicArea?: string;
  stem?: string;
  lastWrongAt?: string;
}

export interface StudentNotification {
  id: string;
  type: "class" | "material" | "exam" | "banqueo" | "event" | "system";
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  targetTab?: string;
}

export interface StudentLastActivity {
  type: "class" | "exam" | "flashcard" | "clinical_case" | "h5p";
  title: string;
  targetTab: string;
  at: string;
}

export interface StudentProgressData {
  classProgress: Record<string, ClassDayProgress>; // key: `${classId}::${dayId}`
  examResults: StudentExamResult[];
  questionStats: Record<string, StudentQuestionStat>;
  notifications: StudentNotification[];
  lastActivity: StudentLastActivity | null;
  classNotes?: Record<string, string>; // apuntes propios del alumno, key: classKey
  flashcardProgress?: Record<string, FlashcardProgress>; // key: flashcardId
  /** Fechas de actividad académica "YYYY-MM-DD" — para calcular racha */
  activityDates?: string[];
}
