export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  status: "pending" | "active" | "blocked";
  careerId: string;
  careerSlug: string;
  careerName: string;
  careerColor: string;
  careerGradient: string;
  careerIcon: string;
  isAdmin?: boolean;
  accessType?: "full" | "demo";
  demoExpiresAt?: string | null;
  demoExpired?: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  [key: string]: unknown;
}

const API_BASE = "/api";
const TOKEN_STORAGE_KEY = "aula_token";

// Token de sesión guardado por el login (App.tsx usa la misma clave).
function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let lastError: unknown;
  const isGet = (!options.method || options.method.toUpperCase() === "GET");
  const cacheBust = isGet ? `?_t=${Date.now()}` : "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const token = getStoredToken();
      const auth = token ? { Authorization: `Bearer ${token}` } : {};
      // El Authorization explícito del llamador tiene prioridad sobre el guardado.
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...auth,
        ...((options.headers as Record<string, string>) || {}),
      };
      // Ninguna vista debe permanecer indefinidamente en "Cargando" si una
      // conexión queda abierta. El backend normalmente responde en segundos;
      // al superar el límite mostramos una acción de reintento al usuario.
      const aborter = options.signal ? null : new AbortController();
      const timeout = aborter
        ? setTimeout(() => aborter.abort(), 12_000)
        : null;
      let res: Response;
      try {
        res = await fetch(`${API_BASE}${path}${cacheBust}`, {
          ...options,
          headers,
          signal: options.signal || aborter?.signal,
        });
      } finally {
        if (timeout) clearTimeout(timeout);
      }
      // Un 503 puede ser una acción requerida (por ejemplo, una migración de
      // Supabase pendiente), no un fallo transitorio. Conservamos el mensaje
      // exacto para que el administrador sepa qué corregir.
      const data = (await res.json()) as ApiResponse<T>;
      // Demo de 48 h vencida: el servidor cierra el aula y la app muestra el panel de pago.
      if (res.status === 402 && (data as any).code === "DEMO_EXPIRED") {
        try { window.dispatchEvent(new CustomEvent("aula:demo-expired")); } catch { /* noop */ }
        throw new Error(data.message || "Tu acceso demo terminó.");
      }
      if (res.status >= 500 && res.status !== 503 && attempt === 0) {
        lastError = new Error(data.message || "El servidor está procesando la solicitud. Reintentando...");
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      if (!res.ok || data.success === false) {
        throw new Error(data.message || "Ocurrió un error inesperado.");
      }
      return data as unknown as T;
    } catch (err) {
      lastError = err;
      const isNetwork = err instanceof TypeError;
      if (!isNetwork && err instanceof Error && /servidor está procesando/i.test(err.message)) {
        continue;
      }
      if (attempt === 0 && isNetwork) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      throw err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Ocurrió un error inesperado.");
}

export function authHeaders(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export const api = {
  async requestFreeTrial(email: string): Promise<{ success: boolean }> {
    return request("/free-trial/request", { method: "POST", body: JSON.stringify({ email }) });
  },
  async getLoginImages(): Promise<{ success: boolean; images: Record<string, string> }> {
    return request("/public/login-images");
  },
  async adminListLoginImages(token: string): Promise<{ success: boolean; ready: boolean; assets: Array<{ key: string; contentType: string; byteSize: number; updatedAt: string }> }> {
    return request("/admin/login-images", { headers: authHeaders(token) });
  },
  async adminSaveLoginImage(token: string, key: string, dataUrl: string): Promise<{ success: boolean; url: string }> {
    return request(`/admin/login-images/${encodeURIComponent(key)}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ dataUrl }) });
  },
  async adminRestoreLoginImage(token: string, key: string): Promise<{ success: boolean }> {
    return request(`/admin/login-images/${encodeURIComponent(key)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminCreateBackup(token: string): Promise<{ success: boolean; createdAt: string; unavailable?: string[]; [key: string]: unknown }> {
    return request("/admin/backup", { headers: authHeaders(token) });
  },
  async adminListFreeTrials(token: string, filters: { search?: string; status?: string; from?: string; to?: string } = {}): Promise<any> {
    const query = new URLSearchParams();
    if (filters.search) query.set("search", filters.search);
    if (filters.status) query.set("status", filters.status);
    if (filters.from) query.set("from", filters.from);
    if (filters.to) query.set("to", filters.to);
    return request(`/admin/free-trials${query.size ? `?${query.toString()}` : ""}`, { headers: authHeaders(token) });
  },
  async adminSaveFreeTrialSettings(token: string, payload: Record<string, unknown>): Promise<{ success: boolean }> {
    return request("/admin/free-trials/settings", { method: "PUT", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminSaveFreeTrialAccount(token: string, userId: string, payload: Record<string, unknown>): Promise<{ success: boolean }> {
    return request(`/admin/free-trials/${encodeURIComponent(userId)}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async getCareers(): Promise<{ careers: Array<Record<string, unknown>> }> {
    return request("/careers");
  },
  async adminListCareers(token: string): Promise<{ success: boolean; careers: any[] }> {
    return request("/admin/careers", { headers: authHeaders(token) });
  },

  // ===== DOCENTES =====
  async listTeachers(): Promise<{ success: boolean; teachers: any[] }> {
    return request("/teachers");
  },
  async adminListTeachers(token: string): Promise<{ success: boolean; teachers: any[] }> {
    return request("/admin/teachers", { headers: authHeaders(token) });
  },
  async adminCreateTeacher(token: string, data: Record<string, unknown>): Promise<{ success: boolean; id?: number }> {
    return request("/admin/teachers", { method: "POST", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminUpdateTeacher(token: string, id: number, data: Record<string, unknown>): Promise<{ success: boolean }> {
    return request(`/admin/teachers/${id}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminDeleteTeacher(token: string, id: number): Promise<{ success: boolean }> {
    return request(`/admin/teachers/${id}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminGetClassCareers(token: string, classKey: string): Promise<{ success: boolean; careerIds: Array<string | number> }> {
    return request(`/admin/classes/${classKey}/careers`, { headers: authHeaders(token) });
  },
  async adminSetClassCareers(token: string, classKey: string, careerIds: Array<string | number>): Promise<{ success: boolean }> {
    return request(`/admin/classes/${classKey}/careers`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ careerIds }) });
  },

  // ===== BANQUEO: SESIONES DE VIDEO =====
  async listBanqueoSessions(): Promise<{ success: boolean; sessions: any[] }> {
    return request("/banqueo/sessions");
  },
  async openBanqueoSession(id: string): Promise<{ success: boolean }> {
    return request(`/student/banqueo-open/${encodeURIComponent(id)}`, { method: "POST" });
  },
  async adminListBanqueoSessions(token: string): Promise<{ success: boolean; sessions: any[] }> {
    return request("/admin/banqueo/sessions", { headers: authHeaders(token) });
  },
  async adminCreateBanqueoSession(token: string, data: Record<string, unknown>): Promise<{ success: boolean; id?: number }> {
    return request("/admin/banqueo/sessions", { method: "POST", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminUpdateBanqueoSession(token: string, id: number, data: Record<string, unknown>): Promise<{ success: boolean }> {
    return request(`/admin/banqueo/sessions/${id}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminDeleteBanqueoSession(token: string, id: number): Promise<{ success: boolean }> {
    return request(`/admin/banqueo/sessions/${id}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminCreateCareer(token: string, data: Record<string, unknown>): Promise<{ success: boolean; insertId?: string; message?: string }> {
    return request("/admin/careers", { method: "POST", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminUpdateCareer(token: string, id: string, data: Record<string, unknown>): Promise<{ success: boolean; message?: string }> {
    return request(`/admin/careers/${id}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminDeleteCareer(token: string, id: string): Promise<{ success: boolean; message?: string }> {
    return request(`/admin/careers/${id}`, { method: "DELETE", headers: authHeaders(token) });
  },

  async register(payload: {
    fullName: string;
    email: string;
    phone: string;
    careerSlug: string;
    password: string;
  }): Promise<{ message: string; activationCode?: string; phone?: string; userId?: number }> {
    return request("/auth/register", { method: "POST", body: JSON.stringify(payload) });
  },

  async verify(payload: { email: string; code: string }): Promise<{ message: string }> {
    return request("/auth/verify", { method: "POST", body: JSON.stringify(payload) });
  },

  async resendCode(payload: { email: string }): Promise<{ message: string; activationCode?: string }> {
    return request("/auth/resend-code", { method: "POST", body: JSON.stringify(payload) });
  },

  async login(payload: { email: string; password: string }): Promise<{ token: string; user: AuthUser }> {
    return request("/auth/login", { method: "POST", body: JSON.stringify(payload) });
  },

  async adminLogin(payload: { email: string; password: string }): Promise<{ token: string; user: AuthUser }> {
    return request("/auth/admin-login", { method: "POST", body: JSON.stringify(payload) });
  },

  async me(token: string): Promise<{ user: AuthUser }> {
    return request("/auth/me", { headers: authHeaders(token) });
  },

  async logout(token: string): Promise<{ success: boolean }> {
    return request("/auth/logout", { method: "POST", headers: authHeaders(token) });
  },

  async changePassword(token: string, currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    return request("/auth/change-password", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async adminListUsers(token: string): Promise<{ success: boolean; users: Array<Record<string, unknown>> }> {
    return request("/admin/users", { headers: authHeaders(token) });
  },

  async adminSetPassword(token: string, userId: number, newPassword: string): Promise<{ success: boolean; message: string }> {
    return request(`/admin/users/${userId}/password`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ newPassword }),
    });
  },

  async getStudentProgress(token: string): Promise<{ success: boolean; progress: any }> {
    return request("/student/progress", { headers: authHeaders(token) });
  },

  async saveStudentProgress(token: string, progress: any): Promise<{ success: boolean; progress: any }> {
    return request("/student/progress", {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(progress),
    });
  },

  // ===== AULA POR GRUPO (producción) =====
  async getBootstrap(token: string): Promise<any> {
    return request("/student/bootstrap", { headers: authHeaders(token) });
  },

  async getStudentClass(token: string, classKey: string): Promise<{ success: boolean; class: any }> {
    return request(`/student/class/${encodeURIComponent(classKey)}`, { headers: authHeaders(token) });
  },

  // ===== ADMIN: GRUPOS 👥 =====
  async adminListGroups(token: string, careerId?: string): Promise<{ success: boolean; groups: any[] }> {
    const q = careerId ? `?careerId=${careerId}` : "";
    return request(`/admin/groups${q}`, { headers: authHeaders(token) });
  },
  async adminCreateGroup(token: string, data: Record<string, unknown>): Promise<{ success: boolean; insertId?: string; message?: string }> {
    return request("/admin/groups", { method: "POST", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminUpdateGroup(token: string, id: string | number, data: Record<string, unknown>): Promise<{ success: boolean }> {
    return request(`/admin/groups/${id}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminDeleteGroup(token: string, id: string | number): Promise<{ success: boolean }> {
    return request(`/admin/groups/${id}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminGroupStudents(token: string, id: string | number): Promise<{ success: boolean; students: any[] }> {
    return request(`/admin/groups/${id}/students`, { headers: authHeaders(token) });
  },
  async adminAssignStudent(token: string, groupId: string | number, userId: string | number): Promise<{ success: boolean; message?: string }> {
    return request(`/admin/groups/${groupId}/students`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ userId }) });
  },
  async adminSetUserGroup(token: string, userId: string | number, groupId: string | number): Promise<{ success: boolean; message?: string }> {
    return request(`/admin/users/${userId}/group`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ groupId }) });
  },
  async adminUnassignStudent(token: string, groupId: string | number, userId: string | number): Promise<{ success: boolean }> {
    return request(`/admin/groups/${groupId}/students/${userId}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminGroupContent(token: string, id: string | number): Promise<{ success: boolean; content: any[] }> {
    return request(`/admin/groups/${id}/content`, { headers: authHeaders(token) });
  },
  async adminSaveGroupContent(token: string, id: string | number, items: Array<Record<string, unknown>>): Promise<{ success: boolean; message?: string }> {
    return request(`/admin/groups/${id}/content`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ items }) });
  },

  // ===== ADMIN: CONTENIDO 📚 =====
  async adminListAreas(token: string): Promise<{ success: boolean; areas: any[] }> {
    return request("/admin/areas", { headers: authHeaders(token) });
  },
  async adminCreateArea(token: string, name: string): Promise<{ success: boolean; insertId?: number }> {
    return request("/admin/areas", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ name }) });
  },
  async adminListClasses(token: string): Promise<{ success: boolean; classes: any[] }> {
    return request("/admin/classes", { headers: authHeaders(token) });
  },
  async adminGetClass(token: string, key: string): Promise<{ success: boolean; class: any }> {
    return request(`/admin/classes/${encodeURIComponent(key)}`, { headers: authHeaders(token) });
  },
  async adminSaveClass(token: string, payload: Record<string, unknown>): Promise<{ success: boolean; classKey?: string; message?: string }> {
    return request("/admin/classes", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminUpdateClass(token: string, key: string, payload: Record<string, unknown>): Promise<{ success: boolean; classKey?: string; message?: string }> {
    return request(`/admin/classes/${encodeURIComponent(key)}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteClass(token: string, key: string): Promise<{ success: boolean }> {
    return request(`/admin/classes/${encodeURIComponent(key)}`, { method: "DELETE", headers: authHeaders(token) });
  },

  // ===== CPANEL: gestión total =====
  async adminSetUserStatus(token: string, id: string | number, status: string): Promise<{ success: boolean }> {
    return request(`/admin/users/${id}/status`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ status }) });
  },
  async adminUserDetail(token: string, id: number): Promise<{ success: boolean; detail: any }> {
    return request(`/admin/users/${id}/detail`, { headers: authHeaders(token) });
  },
  async adminSimulacroQuestions(token: string): Promise<{ success: boolean; questions: any[]; count: number }> {
    return request("/admin/simulacro", { headers: authHeaders(token) });
  },
  async adminAddSimulacroQuestions(token: string, items: any[]): Promise<{ success: boolean; inserted?: number; updated?: number; total?: number }> {
    return request("/admin/simulacro/questions", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ items }) });
  },
  async adminDeleteSimulacroQuestion(token: string, key: string): Promise<{ success: boolean }> {
    return request(`/admin/simulacro/questions/${encodeURIComponent(key)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminListGlobalExams(token: string): Promise<{ success: boolean; exams: any[] }> {
    return request("/admin/exams-global", { headers: authHeaders(token) });
  },
  async adminGetGlobalExam(token: string, key: string): Promise<{ success: boolean; exam?: any }> {
    return request(`/admin/exams-global/${encodeURIComponent(key)}`, { headers: authHeaders(token) });
  },
  async adminSetExamMeta(token: string, key: string, meta: { status?: string; audienceGroupId?: string | null }): Promise<{ success: boolean }> {
    return request(`/admin/exams-global/${encodeURIComponent(key)}/meta`, { method: "POST", headers: authHeaders(token), body: JSON.stringify(meta) });
  },
  async adminSaveGlobalExam(token: string, payload: any): Promise<{ success: boolean; examKey?: string }> {
    return request("/admin/exams-global", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteGlobalExam(token: string, key: string): Promise<{ success: boolean }> {
    return request(`/admin/exams-global/${encodeURIComponent(key)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminListLibrary(token: string): Promise<{ success: boolean; items: any[] }> {
    return request("/admin/library", { headers: authHeaders(token) });
  },
  async adminSaveLibraryItem(token: string, payload: any): Promise<{ success: boolean }> {
    return request("/admin/library", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteLibraryItem(token: string, key: string): Promise<{ success: boolean }> {
    return request(`/admin/library/${encodeURIComponent(key)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async getAreaSemana(token: string): Promise<{ success: boolean; area: string | null }> {
    return request("/area-semana", { headers: authHeaders(token) });
  },
  async setAreaSemana(token: string, area: string | null): Promise<{ success: boolean; area: string | null }> {
    return request("/area-semana", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ area }) });
  },
  async getNormateca(token: string): Promise<{ success: boolean; base: string; recursos: any[] }> {
    return request("/normateca", { headers: authHeaders(token) });
  },
  async adminGetNormateca(token: string): Promise<{ success: boolean; base: string; recursos: any[]; config: Record<string, any> }> {
    return request("/admin/normateca", { headers: authHeaders(token) });
  },
  async adminSaveNormateca(token: string, config: Record<string, any>): Promise<{ success: boolean; config: Record<string, any> }> {
    return request("/admin/normateca", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ config }) });
  },
  async adminListH5P(token: string): Promise<{ success: boolean; items: any[] }> {
    return request("/admin/h5p", { headers: authHeaders(token) });
  },
  async adminSaveH5P(token: string, payload: any): Promise<{ success: boolean }> {
    return request("/admin/h5p", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteH5P(token: string, key: string): Promise<{ success: boolean }> {
    return request(`/admin/h5p/${encodeURIComponent(key)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminListDecks(token: string): Promise<{ success: boolean; items: any[] }> {
    return request("/admin/decks", { headers: authHeaders(token) });
  },
  async adminSaveDeck(token: string, payload: any): Promise<{ success: boolean }> {
    return request("/admin/decks", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteDeck(token: string, key: string): Promise<{ success: boolean }> {
    return request(`/admin/decks/${encodeURIComponent(key)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  // Flashcard Topics
  async adminListFlashcardTopics(token: string, careerId?: string, thematicArea?: string): Promise<{ success: boolean; topics: any[] }> {
    const params = new URLSearchParams();
    if (careerId) params.append("careerId", careerId);
    if (thematicArea) params.append("thematicArea", thematicArea);
    return request(`/admin/flashcard-topics?${params.toString()}`, { headers: authHeaders(token) });
  },
  async adminCreateFlashcardTopic(token: string, payload: any): Promise<{ success: boolean; id: string }> {
    return request("/admin/flashcard-topics", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminUpdateFlashcardTopic(token: string, id: string, payload: any): Promise<{ success: boolean }> {
    return request(`/admin/flashcard-topics/${encodeURIComponent(id)}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteFlashcardTopic(token: string, id: string): Promise<{ success: boolean }> {
    return request(`/admin/flashcard-topics/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  // Flashcard Decks (Admin - new system)
  async adminListFlashcardDecks(token: string, topicId?: string): Promise<{ success: boolean; decks: any[] }> {
    const params = new URLSearchParams();
    if (topicId) params.append("topicId", topicId);
    return request(`/admin/flashcard-decks?${params.toString()}`, { headers: authHeaders(token) });
  },
  async adminCreateFlashcardDeck(token: string, payload: any): Promise<{ success: boolean; id: string; deckKey: string }> {
    return request("/admin/flashcard-decks", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminUpdateFlashcardDeck(token: string, id: string, payload: any): Promise<{ success: boolean }> {
    return request(`/admin/flashcard-decks/${encodeURIComponent(id)}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteFlashcardDeck(token: string, id: string): Promise<{ success: boolean }> {
    return request(`/admin/flashcard-decks/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  // Flashcards (Admin - new system)
  async adminListFlashcards(token: string, deckId: string): Promise<{ success: boolean; cards: any[] }> {
    return request(`/admin/flashcard-decks/${encodeURIComponent(deckId)}/cards`, { headers: authHeaders(token) });
  },
  async adminCreateFlashcard(token: string, deckId: string, payload: any): Promise<{ success: boolean; id: string }> {
    return request(`/admin/flashcard-decks/${encodeURIComponent(deckId)}/cards`, { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminUpdateFlashcard(token: string, id: string, payload: any): Promise<{ success: boolean }> {
    return request(`/admin/flashcards/${encodeURIComponent(id)}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteFlashcard(token: string, id: string): Promise<{ success: boolean }> {
    return request(`/admin/flashcards/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  // Flashcard Topics (Student - new system)
  async getFlashcardTopics(): Promise<{ success: boolean; topics: any[] }> {
    return request("/student/flashcard-topics");
  },
  async getFlashcardDecks(topicId: string): Promise<{ success: boolean; decks: any[] }> {
    return request(`/student/flashcard-decks?topicId=${encodeURIComponent(topicId)}`);
  },
  async getFlashcardDeck(deckKey: string): Promise<{ success: boolean; deck: any }> {
    return request(`/student/flashcard-deck/${encodeURIComponent(deckKey)}`);
  },
  // Flashcard Attempts (Student - new system)
  async startFlashcardAttempt(deckKey: string): Promise<{ success: boolean; attemptId: string; deckTitle: string; totalCards: number; cards: any[] }> {
    return request(`/student/flashcard-start/${encodeURIComponent(deckKey)}`, { method: "POST" });
  },
  async answerFlashcard(payload: { attemptId: string; flashcardId: string; studentAnswer: string; timeSpentSeconds: number }): Promise<{ success: boolean; correctAnswer: string; explanation: string; isCorrect: boolean }> {
    return request("/student/flashcard-answer", { method: "POST", body: JSON.stringify(payload) });
  },
  async finishFlashcardAttempt(attemptId: string): Promise<{ success: boolean; totalCards: number; studiedCards: number; correctCount: number; incorrectCount: number; durationSeconds: number }> {
    return request(`/student/flashcard-finish/${encodeURIComponent(attemptId)}`, { method: "POST" });
  },
  // Flashcard Progress (SM-2)
  async getFlashcardProgress(flashcardId: string): Promise<{ success: boolean; progress: any }> {
    return request(`/student/flashcard-progress/${encodeURIComponent(flashcardId)}`);
  },
  async updateFlashcardProgress(flashcardId: string, known: boolean): Promise<{ success: boolean; progress: any }> {
    return request(`/student/flashcard-progress/${encodeURIComponent(flashcardId)}`, { method: "POST", body: JSON.stringify({ known }) });
  },
  async adminListClinical(token: string): Promise<{ success: boolean; items: any[] }> {
    return request("/admin/clinical", { headers: authHeaders(token) });
  },
  async adminSaveClinical(token: string, payload: any): Promise<{ success: boolean }> {
    return request("/admin/clinical", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteClinical(token: string, slug: string): Promise<{ success: boolean }> {
    return request(`/admin/clinical/${encodeURIComponent(slug)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  // Clinical Topics (Casos Clínicos)
  async adminListClinicalTopics(token: string, careerId?: string, thematicArea?: string): Promise<{ success: boolean; topics: any[] }> {
    const params = new URLSearchParams();
    if (careerId) params.append("careerId", careerId);
    if (thematicArea) params.append("thematicArea", thematicArea);
    return request(`/admin/clinical-topics?${params.toString()}`, { headers: authHeaders(token) });
  },
  async adminCreateClinicalTopic(token: string, payload: any): Promise<{ success: boolean; id: string }> {
    return request("/admin/clinical-topics", { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminUpdateClinicalTopic(token: string, id: string, payload: any): Promise<{ success: boolean }> {
    return request(`/admin/clinical-topics/${encodeURIComponent(id)}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(payload) });
  },
  async adminDeleteClinicalTopic(token: string, id: string): Promise<{ success: boolean }> {
    return request(`/admin/clinical-topics/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminListClinicalQuestions(token: string, topicId: string): Promise<{ success: boolean; questions: any[] }> {
    return request(`/admin/clinical-questions/${encodeURIComponent(topicId)}`, { headers: authHeaders(token) });
  },
  async adminImportClinicalQuestions(token: string, topicId: string, questions: any[]): Promise<{ success: boolean; inserted: number }> {
    return request(`/admin/clinical-questions/${encodeURIComponent(topicId)}`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ questions }) });
  },
  async adminDeleteClinicalQuestion(token: string, id: string): Promise<{ success: boolean }> {
    return request(`/admin/clinical-questions/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders(token) });
  },
  // Student Clinical APIs
  async getClinicalTopics(): Promise<{ success: boolean; topics: any[] }> {
    return request("/student/clinical-topics");
  },
  async getClinicalStats(topicId: string): Promise<{ success: boolean; stats: any }> {
    return request(`/student/clinical-stats/${encodeURIComponent(topicId)}`);
  },
  async startClinicalAttempt(topicId: string): Promise<{ success: boolean; attemptId: string; questions: any[]; totalQuestions: number; topicName: string; thematicArea: string }> {
    return request(`/student/clinical-start/${encodeURIComponent(topicId)}`, { method: "POST" });
  },
  async answerClinicalQuestion(payload: { attemptId: string; questionId: string; selectedAnswer: string | null; timeSpentSeconds: number }): Promise<{ success: boolean; correctAnswer: string; explanation: string; legalBasis: string; isCorrect: boolean; timedOut: boolean }> {
    return request("/student/clinical-answer", { method: "POST", body: JSON.stringify(payload) });
  },
  async finishClinicalAttempt(attemptId: string): Promise<{ success: boolean; score: number; correctAnswers: number; incorrectAnswers: number; timedOutCount: number; totalQuestions: number; durationSeconds: number }> {
    return request(`/student/clinical-finish/${encodeURIComponent(attemptId)}`, { method: "POST" });
  },
  async getClinicalHistory(): Promise<{ success: boolean; history: any[] }> {
    return request("/student/clinical-history");
  },
  async adminGetCms(token: string): Promise<{ success: boolean; banner: any; messages: any; nextActivity: any }> {
    return request("/admin/cms", { headers: authHeaders(token) });
  },
  async adminSaveCmsBanner(token: string, data: any): Promise<{ success: boolean }> {
    return request("/admin/cms/banner", { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminSaveCmsMessages(token: string, data: any): Promise<{ success: boolean }> {
    return request("/admin/cms/messages", { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminSaveCmsNext(token: string, data: any): Promise<{ success: boolean }> {
    return request("/admin/cms/next", { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },

  // ===== CPANEL ERP v2 =====
  async adminBulkCreateUsers(token: string, rows: any[]): Promise<{ success: boolean; created?: number; errors?: string[] }> {
    return request("/admin/users/bulk", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ rows }) });
  },
  async adminEditUser(token: string, id: string | number, data: any): Promise<{ success: boolean }> {
    return request(`/admin/users/${id}/edit`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminDeleteUser(token: string, id: string | number): Promise<{ success: boolean }> {
    return request(`/admin/users/${id}`, { method: "DELETE", headers: authHeaders(token) });
  },
  async adminCopyGroupContent(token: string, sourceId: string | number, targetGroupId: string | number): Promise<{ success: boolean; copied?: number; message?: string }> {
    return request(`/admin/groups/${sourceId}/copy-content`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ targetGroupId }) });
  },
  async adminStats(token: string): Promise<{ success: boolean; stats: any }> {
    return request("/admin/stats", { headers: authHeaders(token) });
  },
  async adminAllResults(token: string): Promise<{ success: boolean; results: any[] }> {
    return request("/admin/results", { headers: authHeaders(token) });
  },
  async adminGetAuditLog(token: string, limit = 150): Promise<{ success: boolean; entries: any[] }> {
    return request(`/admin/audit-log?limit=${limit}`, { headers: authHeaders(token) });
  },

  // ===== DEMO 48 h · PAGOS · COHORTES =====
  async getPaymentInfo(token: string): Promise<{ success: boolean; payment: Record<string, string>; access?: any }> {
    return request("/student/payment-info", { headers: authHeaders(token) });
  },
  async adminApproveUser(token: string, id: string | number, mode: "inscrito" | "demo", groupId?: string): Promise<{ success: boolean; assignedGroup?: string | null; demoHours?: number }> {
    return request(`/admin/users/${id}/approve`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ mode, groupId: groupId || undefined }) });
  },
  async adminSetUserAccess(token: string, id: string | number, mode: "full" | "demo", hours?: number): Promise<{ success: boolean }> {
    return request(`/admin/users/${id}/access`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ mode, hours }) });
  },
  async adminGetPaymentSettings(token: string): Promise<{ success: boolean; payment: Record<string, string> }> {
    return request("/admin/payment-settings", { headers: authHeaders(token) });
  },
  async adminSavePaymentSettings(token: string, data: Record<string, string>): Promise<{ success: boolean }> {
    return request("/admin/payment-settings", { method: "POST", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminListCohorts(token: string): Promise<{ success: boolean; cohorts: any[] }> {
    return request("/admin/cohorts", { headers: authHeaders(token) });
  },
  async adminSaveCohort(token: string, data: Record<string, unknown>): Promise<{ success: boolean; id: string }> {
    return request("/admin/cohorts", { method: "POST", headers: authHeaders(token), body: JSON.stringify(data) });
  },
  async adminDeleteCohort(token: string, id: string): Promise<{ success: boolean }> {
    return request(`/admin/cohorts/${encodeURIComponent(id)}`, { method: "DELETE", headers: authHeaders(token) });
  },

  // ===== IA GENERATIVA (panel) =====
};
