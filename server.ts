import express from "express";
import path from "path";
import { Readable } from "stream";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { normalizeClassThematicArea } from "./src/lib/classCatalog.ts";

dotenv.config();

// Única fuente de datos: MySQL/MariaDB administrado por Hostinger.
// db.ts crea el pool de forma perezosa, sin conectar durante el build.
import * as dbReal from "./db.ts";
import {
  ensureSchemaV2, accessInfoFromUserRow, approveUser, setUserAccess, markDemoRequested,
  getAppSettings, saveAppSettings, PAYMENT_SETTING_KEYS, getPaymentSettings, listCohorts, saveCohort, deleteCohort, DEMO_HOURS,
} from "./db.ts";
import { createAutomationRouter } from "./automationApi.ts";
import { ensureLiveTables, registerLiveRoutes } from "./live.ts";
const dbModule: any = dbReal;
console.log("[DB] Configuración de MySQL/Hostinger detectada.");

const {
  getPool,
  testDatabaseConnection,
  hashPassword,
  verifyPassword,
  generateActivationCode,
  generateSessionToken,
  findCareerBySlug,
  listCareers,
  createCareer,
  updateCareer,
  deleteCareer,
  listTeachers,
  adminListTeachers,
  createTeacher,
  updateTeacher,
  deleteTeacher,
  setClassCareers,
  getClassCareers,
  listBanqueoSessions,
  adminListBanqueoSessions,
  createBanqueoSession,
  updateBanqueoSession,
  deleteBanqueoSession,
  findUserByEmail,
  findUserByToken,
  getStudentProgress,
  saveStudentProgress,
  writeAudit,
  listAuditLog,
  listGroups,
  createGroup,
  updateGroup,
  deleteGroup,
  setGroupStatus,
  listGroupStudents,
  assignUserToGroup,
  unassignUserFromGroup,
  getUserGroup,
  getGroupContent,
  setGroupContent,
  getClassForStudent,
  getStudentCatalog,
  adminListAreas,
  adminCreateArea,
  adminListClasses,
  adminGetClass,
  adminSaveClass,
  adminDeleteClass,
  getAulaExtras,
  setUserStatus,
  getUserDetail,
  addSimulacroQuestions,
  listSimulacroQuestions,
  deleteSimulacroQuestion,
  listGlobalExams,
  getGlobalExam,
  setGlobalExamMeta,
  saveGlobalExam,
  deleteGlobalExam,
  listLibraryAdmin,
  saveLibraryItem,
  deleteLibraryItem,
  listH5PAdmin,
  saveH5PContent,
  deleteH5PContent,
  listDecksAdmin,
  saveDeck,
  deleteDeck,
  listFlashcardTopics,
  createFlashcardTopic,
  updateFlashcardTopic,
  deleteFlashcardTopic,
  // New flashcard system (Admin)
  listFlashcardTopicsAdmin,
  createFlashcardTopicAdmin,
  updateFlashcardTopicAdmin,
  deleteFlashcardTopicAdmin,
  listFlashcardDecksAdmin,
  createFlashcardDeckAdmin,
  updateFlashcardDeckAdmin,
  deleteFlashcardDeckAdmin,
  listFlashcardsAdmin,
  createFlashcardAdmin,
  updateFlashcardAdmin,
  deleteFlashcardAdmin,
  // New flashcard system (Student)
  listFlashcardTopicsForStudent,
  listFlashcardDecksForStudent,
  getFlashcardDeckWithCards,
  startFlashcardAttempt,
  answerFlashcard,
  finishFlashcardAttempt,
  getFlashcardProgress,
  updateFlashcardProgress,
  listClinicalBatchesAdmin,
  saveClinicalBatch,
  deleteClinicalBatch,
  listClinicalTopicsAdmin,
  createClinicalTopic,
  updateClinicalTopic,
  deleteClinicalTopic,
  listClinicalQuestionsAdmin,
  saveClinicalQuestions,
  deleteClinicalQuestion,
  getClinicalTopicsForStudent,
  startClinicalAttempt,
  answerClinicalQuestion,
  finishClinicalAttempt,
  getStudentClinicalHistory,
  getStudentClinicalStats,
  getCmsAdmin,
  updateCmsBanner,
  updateCmsMessages,
  updateCmsNextActivity,
  bulkCreateUsers,
  adminUpdateUser,
  adminDeleteUser,
  copyGroupContent,
  getSystemStats,
  getAllResults,
  listLoginVisualAssets,
  isLoginVisualAssetStorageReady,
  getLoginVisualAsset,
  saveLoginVisualAsset,
  deleteLoginVisualAsset,
  buildAdminBackup,
  isFreeTrialStorageReady,
  getFreeTrialSettings,
  saveFreeTrialSettings,
  listFreeTrialAccounts,
  saveFreeTrialAccount,
  requestFreeTrialByEmail,
  canFreeTrialOpen,
  recordFreeTrialContentOpen,
} = dbModule;

const app = express();
// Detrás del proxy de Railway/Hoster: habilita req.ip real para rate-limit y auditoría
app.set("trust proxy", 1);
// En hosting (Hostinger) el puerto lo asigna la plataforma
const PORT = Number(process.env.PORT || 3000);

// El panel de administración es una app PRIVADA que corre solo en el PC del
// administrador (`npm run admin`). El sitio público de los alumnos se despliega
// SIN ADMIN_ENABLED, por lo que todas las rutas /api/admin/* responden 404.
const ADMIN_ENABLED = process.env.ADMIN_ENABLED === "true";

// El webhook de Zoom necesita el cuerpo exacto para validar su firma HMAC.
app.use("/api/zoom/webhook", express.raw({ type: "*/*", limit: "1mb" }));

// Las imágenes del acceso se suben como data URL desde el panel privado.
// El endpoint aplica además su propio límite de 2.5 MB y solo acepta formatos
// raster seguros; este límite permite recibir la codificación base64.
app.use(express.json({ limit: "4mb" }));

// Middleware global de cabeceras de seguridad
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader(
    "Permissions-Policy",
    req.path.startsWith("/zoom-sala")
      ? "camera=(self), microphone=(self), geolocation=(), fullscreen=*, autoplay=*, picture-in-picture=*"
      : "camera=(), microphone=(), geolocation=(), fullscreen=*, autoplay=*, picture-in-picture=*"
  );
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
});

// Rate limiting simple de login (anti fuerza bruta): 10 intentos / 15 min por IP+email
const loginAttempts = new Map<string, number[]>();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
function loginRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const email = String(req.body?.email || "").toLowerCase();
  const key = `${ip}::${email}`;
  const now = Date.now();
  const recent = (loginAttempts.get(key) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  if (recent.length >= LOGIN_MAX_ATTEMPTS) {
    return res.status(429).json({ success: false, message: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." });
  }
  recent.push(now);
  loginAttempts.set(key, recent);
  if (loginAttempts.size > 5000) {
    for (const [k, v] of loginAttempts) if (v.every((t) => now - t >= LOGIN_WINDOW_MS)) loginAttempts.delete(k);
  }
  next();
}

// Rate limiting de registro (anti spam de cuentas): 10 / hora por IP
const regAttempts = new Map<string, number[]>();
const REG_WINDOW_MS = 60 * 60 * 1000;
const REG_MAX = 10;
function registerRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (regAttempts.get(ip) || []).filter((t) => now - t < REG_WINDOW_MS);
  if (recent.length >= REG_MAX) {
    return res.status(429).json({ success: false, message: "Demasiados registros desde esta conexión. Intenta más tarde." });
  }
  recent.push(now);
  regAttempts.set(ip, recent);
  next();
}

// Registra una acción de auditoría (nunca interrumpe el flujo principal)
function audit(req: express.Request, action: string, entity?: string, entityId?: any, meta?: any) {
  writeAudit({
    userId: (req as any).authUser?.id ?? null,
    action,
    entity: entity ?? null,
    entityId: entityId != null ? String(entityId) : null,
    meta: meta ?? null,
    ip: req.ip || null,
  }).catch(() => {});
}

// Middleware: exige sesión válida y rol de administrador
async function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    const auth = req.headers.authorization || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
    if (!token) return res.status(401).json({ success: false, message: "No hay sesión activa." });
    const user = await findUserByToken(token);
    if (!user) return res.status(401).json({ success: false, message: "Sesión inválida o expirada." });
    if (user.status !== "active") return res.status(403).json({ success: false, message: "Tu cuenta no está activa." });
    if (user.role !== "admin") return res.status(403).json({ success: false, message: "No tienes permisos de administrador." });
    (req as any).authUser = user;
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo validar la sesión." });
  }
}

// El administrador opera únicamente desde el panel local (`npm run admin`).
// Este middleware debe registrarse ANTES de cualquier ruta /api/admin para
// evitar que rutas declaradas más arriba queden disponibles en Railway.
app.use("/api/admin", (req, res, next) => {
  if (!ADMIN_ENABLED) {
    return res.status(404).json({ success: false, message: "No encontrado." });
  }
  next();
});

// API privada de automatización (comando `cayces`). Solo responde si
// AUTOMATION_API_KEY está definida en las variables de entorno del hosting;
// sin ella todas sus rutas devuelven 404. No borra contenido ni toca alumnos.
app.use("/api/automation", createAutomationRouter());

// Health Check API
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "CAYCES HUB",
    timestamp: new Date().toISOString(),
  });
});

// ============================================================
// IMÁGENES PÚBLICAS DEL ACCESO
// Las imágenes se sirven desde MySQL. Nunca se guardan en el disco de la
// aplicación, por lo que no se pierden al publicar una versión.
// ============================================================
const LOGIN_IMAGE_KEYS = new Set([
  "hero", "enfermeria", "odontologia", "obstetricia", "farmacia-bioquimica",
  "biologia", "nutricion", "tecnologia-medica", "medicina", "trabajo-social", "psicologia",
]);
const LOGIN_IMAGE_MAX_BYTES = 2_500_000;
const LOGIN_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function isValidLoginImageBuffer(contentType: string, data: Buffer) {
  if (!LOGIN_IMAGE_MIME_TYPES.has(contentType) || data.length === 0 || data.length > LOGIN_IMAGE_MAX_BYTES) return false;
  if (contentType === "image/png") return data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (contentType === "image/jpeg") return data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  return data.length >= 12 && data.subarray(0, 4).toString("ascii") === "RIFF" && data.subarray(8, 12).toString("ascii") === "WEBP";
}

function parseLoginImageDataUrl(value: unknown) {
  const match = typeof value === "string"
    ? value.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/)
    : null;
  if (!match) return null;
  const data = Buffer.from(match[2], "base64");
  return isValidLoginImageBuffer(match[1], data) ? { contentType: match[1], data } : null;
}

app.get("/api/public/login-images", async (_req, res) => {
  try {
    if (!(await isLoginVisualAssetStorageReady())) return res.json({ success: true, images: {} });
    const assets = await listLoginVisualAssets();
    const images = Object.fromEntries(assets
      .filter((asset) => LOGIN_IMAGE_KEYS.has(asset.key))
      .map((asset) => [asset.key, `/api/public/login-images/${encodeURIComponent(asset.key)}?v=${encodeURIComponent(asset.updatedAt)}`]));
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, images });
  } catch (err) {
    console.error("[public/login-images GET]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar las imágenes." });
  }
});

app.get("/api/public/login-images/:assetKey", async (req, res) => {
  try {
    const assetKey = String(req.params.assetKey || "");
    if (!LOGIN_IMAGE_KEYS.has(assetKey)) return res.status(404).end();
    const asset = await getLoginVisualAsset(assetKey);
    if (!asset) return res.status(404).end();
    res.setHeader("Content-Type", asset.contentType);
    res.setHeader("Content-Length", String(asset.data.length));
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(asset.data);
  } catch (err) {
    console.error("[public/login-image GET]", err);
    res.status(500).end();
  }
});

// ============================================================
// PROXY DE STREAMING DIRECTO DE GOOGLE DRIVE PARA REPRODUCTOR NATIVO HTML5
// Permite reproducir videos de Google Drive dentro del reproductor nativo <video>
// de la app sin mostrar la interfaz rota de Drive móvil ni enlaces externos.
// ============================================================
const gdriveStreamMetaCache = new Map<string, { url: string; cookie: string; expiresAt: number }>();

app.get("/api/stream/gdrive/:fileId", async (req, res) => {
  const fileId = String(req.params.fileId || "").trim();
  if (!/^[a-zA-Z0-9_-]{10,80}$/.test(fileId)) {
    return res.status(400).end();
  }

  const abortController = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) abortController.abort();
  });

  const ua =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
  const rangeHeader = req.headers.range || "bytes=0-";

  try {
    const now = Date.now();
    let cached = gdriveStreamMetaCache.get(fileId);
    if (cached && cached.expiresAt < now) {
      gdriveStreamMetaCache.delete(fileId);
      cached = undefined;
    }

    const baseDownloadUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`;
    let targetUrl = cached?.url || baseDownloadUrl;
    let cookieHeader = cached?.cookie || "";

    const makeFetch = (url: string, cookie: string) =>
      fetch(url, {
        method: "GET",
        headers: {
          "User-Agent": ua,
          Range: String(rangeHeader),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        redirect: "follow",
        signal: abortController.signal,
      });

    let upstream = await makeFetch(targetUrl, cookieHeader);
    let contentType = String(upstream.headers.get("content-type") || "").toLowerCase();

    // Si la URL principal no devuelve video, probamos la ruta clásica de Drive (uc?export=download).
    if (!cached && (!upstream.ok || contentType.includes("text/html")) ) {
      const altUrl = `https://drive.google.com/uc?export=download&confirm=t&id=${encodeURIComponent(fileId)}`;
      const altResp = await makeFetch(altUrl, cookieHeader);
      const altType = String(altResp.headers.get("content-type") || "").toLowerCase();
      if (altResp.ok && !altType.includes("text/html")) {
        try { await upstream.body?.cancel(); } catch { /* ignore */ }
        upstream = altResp;
        contentType = altType;
        targetUrl = altUrl;
      } else {
        try { await altResp.body?.cancel(); } catch { /* ignore */ }
      }
    }

    // Si Google Drive devuelve la página HTML de confirmación (archivos grandes > 100MB),
    // extraemos todos los campos ocultos del formulario y reintentamos inmediatamente.
    if (upstream.ok && contentType.includes("text/html")) {
      const html = await upstream.text();
      const setCookies =
        typeof (upstream.headers as any).getSetCookie === "function"
          ? ((upstream.headers as any).getSetCookie() as string[])
          : [];
      const newCookie = setCookies.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
      if (newCookie) cookieHeader = newCookie;

      const actionMatch = html.match(/<form[^>]+action="([^"]+)"/i);
      const hiddenInputs = Array.from(
        html.matchAll(/<input[^>]+type="hidden"[^>]*>/gi)
      ).map((m) => m[0]);
      const params = new URLSearchParams();
      for (const input of hiddenInputs) {
        const name = input.match(/name="([^"]+)"/i)?.[1];
        const value = input.match(/value="([^"]*)"/i)?.[1] ?? "";
        if (name) params.set(name, value.replace(/&amp;/g, "&"));
      }
      if (!params.get("id")) params.set("id", fileId);
      if (!params.get("export")) params.set("export", "download");
      if (!params.get("confirm")) params.set("confirm", "t");

      if (params.get("uuid") || params.get("at") || actionMatch?.[1]) {
        const actionUrl = (actionMatch?.[1] || "https://drive.usercontent.google.com/download")
          .replace(/&amp;/g, "&")
          .split("?")[0];
        targetUrl = `${actionUrl}?${params.toString()}`;
        upstream = await makeFetch(targetUrl, cookieHeader);
        contentType = String(upstream.headers.get("content-type") || "").toLowerCase();
      }
    }

    if (
      !upstream.ok ||
      contentType.includes("text/html") ||
      contentType.includes("text/plain") ||
      !upstream.body
    ) {
      console.warn(
        `[stream/gdrive] No se pudo obtener el video ${fileId}: status=${upstream.status} type=${contentType}`
      );
      gdriveStreamMetaCache.delete(fileId);
      try { await upstream.body?.cancel(); } catch { /* ignore */ }
      return res.status(404).end();
    }

    if (!cached) {
      gdriveStreamMetaCache.set(fileId, {
        url: targetUrl,
        cookie: cookieHeader,
        expiresAt: now + 30 * 60 * 1000,
      });
    }

    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader(
      "Content-Type",
      contentType.startsWith("video/") ? contentType : "video/mp4"
    );
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "private, max-age=3600");

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) res.setHeader("Content-Range", contentRange);
    const contentLength = upstream.headers.get("content-length");
    if (contentLength) res.setHeader("Content-Length", contentLength);

    const nodeStream = Readable.fromWeb(upstream.body as any);
    nodeStream.on("error", () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    if (err?.name !== "AbortError" && !res.headersSent) {
      res.status(404).end();
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

// ============================================================
// AULA VIRTUAL - AUTHENTICATION API (Supabase/PostgreSQL)
// ============================================================

// GET /api/careers - Lista de carreras del aula
app.get("/api/careers", async (_req, res) => {
  try {
    const [rows] = await getPool().execute("SELECT * FROM careers ORDER BY id");
    res.json({ success: true, careers: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudieron cargar las carreras. Intenta nuevamente." });
  }
});

// ===== ADMIN: CARRERAS 🎓 (CRUD) =====
app.get("/api/admin/careers", requireAdmin, async (_req, res) => {
  try {
    const [rows] = await getPool().execute(
      `SELECT c.*,
         (SELECT COUNT(*) FROM users u WHERE u.career_id = c.id) AS students_count,
         (SELECT COUNT(*) FROM career_groups g WHERE g.career_id = c.id) AS groups_count
       FROM careers c ORDER BY c.name ASC`
    );
    const careers = (rows as any[]).map((c: any) => ({
      ...c,
      studentsCount: Number(c.students_count || 0),
      groupsCount: Number(c.groups_count || 0),
    }));
    res.json({ success: true, careers });
  } catch (err) {
    console.error("[admin/careers GET]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar las carreras." });
  }
});

app.post("/api/admin/careers", requireAdmin, async (req, res) => {
  try {
    const { name, shortName, icon, color, gradient, description } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: "El nombre de la carrera es obligatorio." });
    }
    const created = await createCareer({ name: String(name), shortName, icon, color, gradient, description });
    audit(req, "career.create", "careers", created.insertId, { name });
    res.json({ success: true, ...created });
  } catch (err: any) {
    if (String(err?.message || "").includes("duplicate") || String(err?.code) === "23505") {
      return res.status(400).json({ success: false, message: "Ya existe una carrera con ese nombre." });
    }
    console.error("[admin/careers POST]", err);
    res.status(500).json({ success: false, message: "No se pudo crear la carrera." });
  }
});

app.put("/api/admin/careers/:id", requireAdmin, async (req, res) => {
  try {
    const { name, shortName, icon, color, gradient, description } = req.body || {};
    if (name !== undefined && !String(name).trim()) {
      return res.status(400).json({ success: false, message: "El nombre de la carrera no puede estar vacío." });
    }
    await updateCareer(req.params.id, { name, shortName, icon, color, gradient, description });
    audit(req, "career.update", "careers", req.params.id, { name });
    res.json({ success: true });
  } catch (err: any) {
    if (String(err?.message || "").includes("duplicate") || String(err?.code) === "23505") {
      return res.status(400).json({ success: false, message: "Ya existe una carrera con ese nombre." });
    }
    console.error("[admin/careers PUT]", err);
    res.status(500).json({ success: false, message: "No se pudo actualizar la carrera." });
  }
});

app.delete("/api/admin/careers/:id", requireAdmin, async (req, res) => {
  try {
    const result = await deleteCareer(req.params.id);
    if (!result.ok) return res.status(400).json({ success: false, message: result.reason });
    audit(req, "career.delete", "careers", req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error("[admin/careers DELETE]", err);
    res.status(500).json({ success: false, message: "No se pudo eliminar la carrera." });
  }
});

// ===== DOCENTES (TEACHERS) =====
app.get("/api/teachers", requireAuth, async (_req, res) => {
  try { res.json({ success: true, teachers: await listTeachers() }); }
  catch (err) { console.error("[teachers GET]", err); res.status(500).json({ success: false }); }
});

app.get("/api/admin/teachers", requireAdmin, async (_req, res) => {
  try { res.json({ success: true, teachers: await adminListTeachers() }); }
  catch (err) { console.error("[admin/teachers GET]", err); res.status(500).json({ success: false }); }
});

app.post("/api/admin/teachers", requireAdmin, async (req, res) => {
  try {
    const { name, specialty, avatarUrl, bio, status } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: "El nombre del docente es obligatorio." });
    const created = await createTeacher({ name: String(name).trim(), specialty, avatarUrl, bio, status });
    audit(req, "teacher.create", "teachers", created.id, { name });
    res.json({ success: true, id: created.id });
  } catch (err) { console.error("[admin/teachers POST]", err); res.status(500).json({ success: false, message: "No se pudo crear el docente." }); }
});

app.put("/api/admin/teachers/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "ID inválido." });
    const { name, specialty, avatarUrl, bio, status } = req.body || {};
    await updateTeacher(id, { name, specialty, avatarUrl, bio, status });
    audit(req, "teacher.update", "teachers", id, { name });
    res.json({ success: true });
  } catch (err) { console.error("[admin/teachers PUT]", err); res.status(500).json({ success: false, message: "No se pudo actualizar el docente." }); }
});

app.delete("/api/admin/teachers/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "ID inválido." });
    await deleteTeacher(id);
    audit(req, "teacher.delete", "teachers", id);
    res.json({ success: true });
  } catch (err) { console.error("[admin/teachers DELETE]", err); res.status(500).json({ success: false, message: "No se pudo eliminar el docente." }); }
});

// Carreras visibles por clase
app.get("/api/admin/classes/:key/careers", requireAdmin, async (req, res) => {
  try {
    const [rows]: any = await getPool().execute(
      `SELECT id FROM classes WHERE class_key = ? LIMIT 1`, [req.params.key]
    );
    const classId = rows[0]?.id;
    if (!classId) return res.status(404).json({ success: false, message: "Clase no encontrada." });
    const careerIds = await getClassCareers(classId);
    res.json({ success: true, careerIds });
  } catch (err) {
    console.error("[class careers GET]", err);
    res.status(500).json({ success: false });
  }
});

app.post("/api/admin/classes/:key/careers", requireAdmin, async (req, res) => {
  try {
    const { careerIds } = req.body || {};
    const [rows]: any = await getPool().execute(
      `SELECT id FROM classes WHERE class_key = ? LIMIT 1`, [req.params.key]
    );
    const classId = rows[0]?.id;
    if (!classId) return res.status(404).json({ success: false, message: "Clase no encontrada." });
    const cleanIds = Array.isArray(careerIds)
      ? careerIds.map((c: any) => String(c ?? "").trim()).filter((c: string) => c.length > 0)
      : [];
    await setClassCareers(classId, cleanIds);
    res.json({ success: true });
  } catch (err) {
    console.error("[class careers POST]", err);
    res.status(500).json({ success: false });
  }
});

// ===== BANQUEO: SESIONES DE VIDEO 🔥 =====
app.get("/api/banqueo/sessions", requireAuth, async (req: any, res) => {
  try {
    const sessions = await listBanqueoSessions(req.authUser?.id);
    res.json({ success: true, sessions });
  } catch (err) {
    console.error("[banqueo/sessions GET]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar las sesiones de banqueo." });
  }
});

app.post("/api/student/banqueo-open/:sessionId", requireAuth, async (req, res) => {
  try {
    if (!(await requireTrialContent(req, res, "banqueo", String(req.params.sessionId)))) return;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo abrir la sesión." });
  }
});

app.get("/api/admin/banqueo/sessions", requireAdmin, async (_req, res) => {
  try {
    const sessions = await adminListBanqueoSessions();
    res.json({ success: true, sessions });
  } catch (err) {
    console.error("[admin/banqueo GET]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar las sesiones." });
  }
});

app.post("/api/admin/banqueo/sessions", requireAdmin, async (req, res) => {
  try {
    const { title, description, tag, videoUrl, posterUrl, durationMinutes,
            lecturer, lecturerRole, topicLabel, apuntes, baseLegal, sortOrder, status, audienceCareerIds, audienceGroupIds } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, message: "El título de la sesión es obligatorio." });
    }
    const created = await createBanqueoSession({
      title: String(title).trim(), description, tag, videoUrl, posterUrl, durationMinutes,
      lecturer, lecturerRole, topicLabel, apuntes, baseLegal, sortOrder, status,
      audienceCareerIds: Array.isArray(audienceCareerIds) ? audienceCareerIds.map(String) : [],
      audienceGroupIds: Array.isArray(audienceGroupIds) ? audienceGroupIds.map(String) : [],
    });
    audit(req, "banqueo.create", "banqueo_sessions", created.id, { title });
    res.json({ success: true, id: created.id });
  } catch (err) {
    console.error("[admin/banqueo POST]", err);
    res.status(500).json({ success: false, message: "No se pudo crear la sesión." });
  }
});

app.put("/api/admin/banqueo/sessions/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "ID inválido." });
    const { title, description, tag, videoUrl, posterUrl, durationMinutes,
            lecturer, lecturerRole, topicLabel, apuntes, baseLegal, sortOrder, status, audienceCareerIds, audienceGroupIds } = req.body || {};
    await updateBanqueoSession(id, {
      title, description, tag, videoUrl, posterUrl, durationMinutes,
      lecturer, lecturerRole, topicLabel, apuntes, baseLegal, sortOrder, status,
      audienceCareerIds: audienceCareerIds === undefined ? undefined : (Array.isArray(audienceCareerIds) ? audienceCareerIds.map(String) : []),
      audienceGroupIds: audienceGroupIds === undefined ? undefined : (Array.isArray(audienceGroupIds) ? audienceGroupIds.map(String) : []),
    });
    audit(req, "banqueo.update", "banqueo_sessions", id, { title });
    res.json({ success: true });
  } catch (err) {
    console.error("[admin/banqueo PUT]", err);
    res.status(500).json({ success: false, message: "No se pudo actualizar la sesión." });
  }
});

app.delete("/api/admin/banqueo/sessions/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, message: "ID inválido." });
    await deleteBanqueoSession(id);
    audit(req, "banqueo.delete", "banqueo_sessions", id);
    res.json({ success: true });
  } catch (err) {
    console.error("[admin/banqueo DELETE]", err);
    res.status(500).json({ success: false, message: "No se pudo eliminar la sesión." });
  }
});

// POST /api/auth/register - Registro de estudiante (estado: pending; el admin activa)
app.post("/api/auth/register", registerRateLimit, async (req, res) => {
  const { fullName, email, phone, careerSlug, password } = req.body || {};

  // Honeypot server-side: si el campo oculto llega relleno es un bot.
  // Respondemos éxito falso SIN crear nada en la base de datos.
  const honeypot = String((req.body || {}).website || "").trim();
  if (honeypot) {
    return res.json({ success: true, message: "Cuenta registrada correctamente." });
  }

  if (!fullName || !email || !phone || !careerSlug || !password) {
    return res.status(400).json({ success: false, message: "Todos los campos son obligatorios." });
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ success: false, message: "El correo electrónico no es válido." });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ success: false, message: "La contraseña debe tener al menos 6 caracteres." });
  }
  if (String(password).length > 64) {
    return res.status(400).json({ success: false, message: "La contraseña no puede tener más de 64 caracteres." });
  }
  if (String(fullName).trim().length > 150) {
    return res.status(400).json({ success: false, message: "El nombre es demasiado largo." });
  }
  if (String(phone).trim().length > 30) {
    return res.status(400).json({ success: false, message: "El número de teléfono no es válido." });
  }

  try {
    const career = await findCareerBySlug(careerSlug);
    if (!career) {
      return res.status(400).json({ success: false, message: "La carrera seleccionada no existe." });
    }

    const existing = await findUserByEmail(email.toLowerCase());
    if (existing) {
      if (existing.status === "pending") {
        return res.status(409).json({
          success: false,
          code: "PENDING",
          message: "Ya tienes una cuenta pendiente de activación. Revisa el código enviado a tu WhatsApp.",
        });
      }
      return res.status(409).json({ success: false, message: "Este correo ya está registrado." });
    }

    const { hash, salt } = hashPassword(String(password));
    const activationCode = generateActivationCode();

    const [result] = await getPool().execute(
      `INSERT INTO users (full_name, email, phone, career_id, password_hash, salt, status, activation_code)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [fullName.trim(), email.toLowerCase().trim(), phone.trim(), career.id, hash, salt, activationCode]
    );

    const userId = (result as any).insertId;
    res.json({
      success: true,
      message: "Cuenta registrada correctamente. Nuestro equipo se ha puesto en contacto con usted vía WhatsApp para activar su cuenta.",
      // No enviamos código de activación al usuario; el admin lo activará desde el panel
      userId,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo registrar tu cuenta. Intenta nuevamente." });
  }
});

// El clic en "Quiero mi prueba gratuita" deja una solicitud pendiente para
// que el administrador la evalúe. No concede acceso ni revela si un correo
// existe en la base de datos.
app.post("/api/free-trial/request", registerRateLimit, async (req, res) => {
  try {
    const email = String(req.body?.email || "").trim();
    if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) await markDemoRequested(email);
    res.json({ success: true });
  } catch (err) {
    console.error("[free-trial/request]", err);
    res.status(500).json({ success: false, message: "No se pudo registrar la solicitud de prueba." });
  }
});

// Inicio de sesión compartido. `mode` separa el acceso de alumnos del acceso
// exclusivo de administración: una cuenta admin NO puede entrar como alumno y
// una cuenta de alumno nunca puede entrar por el acceso de administrador.
async function handleLogin(req: express.Request, res: express.Response, mode: "student" | "admin") {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Ingresa tu correo y contraseña." });
  }

  try {
    const user = await findUserByEmail(String(email).toLowerCase());
    if (!user || !verifyPassword(String(password), user.salt, user.password_hash)) {
      return res.status(401).json({ success: false, message: mode === "admin" ? "Credenciales de administrador no válidas." : "Correo o contraseña incorrectos." });
    }
    const isAdminAccount = user.role === "admin";
    if (mode === "admin" && !isAdminAccount) {
      audit(req, "auth.admin_login_denied", "users", user.id);
      return res.status(403).json({ success: false, message: "Credenciales de administrador no válidas." });
    }
    if (mode === "student" && isAdminAccount) {
      return res.status(403).json({ success: false, code: "ADMIN_ACCOUNT", message: "Esta es una cuenta de administración. Ingresa por el acceso de administrador." });
    }
    if (user.status === "pending") {
      return res.status(403).json({
        success: false,
        code: "PENDING",
        message: "Tu cuenta aún no está activada. Ingresa el código enviado a tu WhatsApp.",
      });
    }
    if (user.status === "blocked") {
      return res.status(403).json({ success: false, message: "Tu cuenta está bloqueada. Contacta al administrador." });
    }

    // Limpia sesiones expiradas del usuario antes de crear una nueva
    try {
      await getPool().execute(
        `DELETE FROM sessions WHERE user_id = ? AND expires_at < NOW()`,
        [user.id]
      );
    } catch { /* noop */ }

    await ensureSchemaV2().catch(() => {});
    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 días
    await getPool().execute(
      `INSERT INTO sessions (user_id, token, expires_at) VALUES (?, ?, ?)`,
      [user.id, token, expiresAt]
    );

    const [rows] = await getPool().execute(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, (u.role = 'admin') AS is_admin,
              u.access_type, u.demo_expires_at, TIMESTAMPDIFF(SECOND, NOW(), u.demo_expires_at) AS demo_seconds_left,
              c.id AS career_id, c.slug AS career_slug, c.name AS career_name,
              c.color AS career_color, c.gradient AS career_gradient, c.icon AS career_icon
       FROM users u JOIN careers c ON c.id = u.career_id
       WHERE u.id = ? LIMIT 1`,
      [user.id]
    );
    const profile = (rows as any[])[0];

    const userShape = profile
      ? {
          id: profile.id,
          fullName: profile.full_name,
          email: profile.email,
          phone: profile.phone,
          status: profile.status,
          isAdmin: Boolean(profile.is_admin),
          careerId: profile.career_id,
          careerSlug: profile.career_slug,
          careerName: profile.career_name,
          careerColor: profile.career_color,
          careerGradient: profile.career_gradient,
          careerIcon: profile.career_icon,
          ...accessInfoFromUserRow(profile),
        }
      : null;

    if (mode === "admin") audit(req, "auth.admin_login", "users", user.id);
    res.json({ success: true, token, user: userShape });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo iniciar sesión. Intenta nuevamente." });
  }
}

// POST /api/auth/login - Inicio de sesión de alumnos
app.post("/api/auth/login", loginRateLimit, (req, res) => handleLogin(req, res, "student"));

// POST /api/auth/admin-login - Acceso exclusivo del administrador
app.post("/api/auth/admin-login", loginRateLimit, (req, res) => handleLogin(req, res, "admin"));

// GET /api/auth/me - Sesión actual
app.get("/api/auth/me", async (req, res) => {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ success: false, message: "No hay sesión activa." });

  try {
    const user = await findUserByToken(token);
    if (!user) return res.status(401).json({ success: false, message: "Sesión inválida o expirada." });
    if (user.status === "blocked") {
      return res.status(403).json({ success: false, message: "Tu cuenta está bloqueada. Contacta al administrador." });
    }
    res.json({
      success: true,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phone: user.phone,
        status: user.status,
        isAdmin: user.role === "admin",
        careerId: user.career_id,
        careerSlug: user.career_slug,
        careerName: user.career_name,
        careerColor: user.career_color,
        careerGradient: user.career_gradient,
        careerIcon: user.career_icon,
        ...accessInfoFromUserRow(user),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo validar la sesión. Intenta nuevamente." });
  }
});

// POST /api/auth/logout - Cerrar sesión
app.post("/api/auth/logout", async (req, res) => {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (token) {
    try {
      await getPool().execute("DELETE FROM sessions WHERE token = ?", [token]);
    } catch { /* noop */ }
  }
  res.json({ success: true });
});

// POST /api/auth/change-password - Cambio de contraseña del alumno (verifica la actual)
app.post("/api/auth/change-password", async (req, res) => {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ success: false, message: "No hay sesión activa." });

  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: "Ingresa la contraseña actual y la nueva." });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ success: false, message: "La nueva contraseña debe tener al menos 6 caracteres." });
  }
  if (String(newPassword).length > 64) {
    return res.status(400).json({ success: false, message: "La nueva contraseña no puede tener más de 64 caracteres." });
  }

  try {
    const user = await findUserByToken(token);
    if (!user) return res.status(401).json({ success: false, message: "Sesión inválida o expirada." });
    if (user.status === "blocked") {
      return res.status(403).json({ success: false, message: "Tu cuenta está bloqueada. Contacta al administrador." });
    }

    if (!verifyPassword(String(currentPassword), user.salt, user.password_hash)) {
      return res.status(400).json({ success: false, message: "La contraseña actual es incorrecta." });
    }

    const { hash, salt } = hashPassword(String(newPassword));
    await getPool().execute(
      `UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`,
      [hash, salt, user.id]
    );

    // Seguridad: cierra TODAS las demás sesiones del usuario (el token actual sigue vivo)
    try {
      await getPool().execute(
        `DELETE FROM sessions WHERE user_id = ? AND token <> ?`,
        [user.id, token]
      );
    } catch { /* noop */ }

    res.json({ success: true, message: "¡Contraseña actualizada correctamente!" });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo cambiar la contraseña. Intenta nuevamente." });
  }
});

// Middleware: extrae el usuario autenticado (devuelve user o 401)
async function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    const auth = req.headers.authorization || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
    if (!token) return res.status(401).json({ success: false, message: "No hay sesión activa." });
    const user = await findUserByToken(token);
    if (!user) return res.status(401).json({ success: false, message: "Sesión inválida o expirada." });
    const access = accessInfoFromUserRow(user);
    (req as any).authUser = user;
    (req as any).authToken = token;
    (req as any).access = access;
    // DEMO vencida: solo puede ver el panel de pago (el resto del aula queda cerrado en el servidor).
    if (access.demoExpired && user.role !== "admin" && req.path !== "/api/student/payment-info") {
      return res.status(402).json({ success: false, code: "DEMO_EXPIRED", message: "Tu acceso demo terminó. Completa tu inscripción para continuar." });
    }
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo validar la sesión." });
  }
}

// Revalida los límites de la prueba gratuita en el servidor antes de entregar
// cualquier contenido. El cliente puede mostrar una tarjeta bloqueada, pero no
// puede obtener el video, preguntas o archivo mediante una URL directa.
async function requireTrialContent(
  req: express.Request,
  res: express.Response,
  type: "class" | "flashcard" | "clinical" | "h5p" | "banqueo" | "exam",
  key: string,
): Promise<boolean> {
  const user = (req as any).authUser;
  const access = await canFreeTrialOpen(user.id, type, key);
  if (access.allowed) {
    if (access.policy) await recordFreeTrialContentOpen(user.id, type, key);
    return true;
  }
  const assignedClass = access.policy?.assignedClassKey;
  const message = type === "class" && assignedClass
    ? "Por el momento, tienes disponible una sola clase de prueba. Continúa aprendiendo con ese contenido."
    : "Este contenido forma parte de la experiencia completa de CAYCES. Activa tu cuenta para continuar aprendiendo.";
  audit(req, "trial.access_denied", type, key, { trialStatus: access.policy?.effectiveStatus || null });
  res.status(403).json({ success: false, code: "TRIAL_LOCKED", message, trial: access.policy || null });
  return false;
}

// GET /api/student/progress - Progreso completo del alumno
app.get("/api/student/progress", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const progress = await getStudentProgress(user.id);
    res.json({ success: true, progress: progress || null });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo cargar tu progreso. Intenta nuevamente." });
  }
});

// POST /api/student/progress - Guardar progreso completo del alumno
app.post("/api/student/progress", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const body = req.body && typeof req.body === "object" ? req.body : {};
      // activityDates: idempotente — sólo fechas únicas "YYYY-MM-DD", máx 365
      const today = new Date().toISOString().slice(0, 10);
      const prevDates: string[] = Array.isArray(body.activityDates) ? body.activityDates : [];
      const mergedDates = Array.from(new Set([...prevDates, today]))
        .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort((a, b) => (a > b ? -1 : 1))
        .slice(0, 365);
      const progress = {
        classProgress: body.classProgress && typeof body.classProgress === "object" ? body.classProgress : {},
        examResults: Array.isArray(body.examResults) ? body.examResults : [],
        questionStats: body.questionStats && typeof body.questionStats === "object" ? body.questionStats : {},
        notifications: Array.isArray(body.notifications) ? body.notifications : [],
        lastActivity: body.lastActivity || null,
        activityDates: mergedDates,
        classNotes:
          body.classNotes && typeof body.classNotes === "object"
            ? Object.fromEntries(
                Object.entries(body.classNotes)
                  .filter(([k, v]) => typeof k === "string" && typeof v === "string")
                  .map(([k, v]) => [k.slice(0, 80), String(v).slice(0, 60000)])
              )
            : {},
      };
    await saveStudentProgress(user.id, progress);
    res.json({ success: true, progress });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo guardar tu progreso. Intenta nuevamente." });
  }
});

// ============================================================
// AULA POR GRUPO (producción)
// El alumno recibe ÚNICAMENTE el contenido habilitado a su grupo.
// ============================================================

// GET /api/student/bootstrap - construye el aula completa según permisos
app.get("/api/student/bootstrap", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    // Secuencial para no agotar el pool de conexiones (Supabase pooler limit)
    const catalog = await getStudentCatalog(user.id);
    const extras = await getAulaExtras(user.id);
    res.json({
      success: true,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        careerName: user.career_name || "",
        careerSlug: user.career_slug || "",
        isAdmin: user.role === "admin",
      },
      access: (req as any).access || accessInfoFromUserRow(user),
      group: catalog.group,
      thematicAreas: catalog.thematicAreas,
      classes: catalog.classes,
      trial: catalog.trial || extras.trial || null,
      ...extras,
    });
  } catch (err) {
    console.error("[bootstrap]", err);
    res.status(500).json({ success: false, message: "No se pudo cargar tu aula. Intenta nuevamente." });
  }
});

// GET /api/student/payment-info - datos para completar la inscripción (Yape, CCI, WhatsApp).
// Es la ÚNICA ruta disponible para una demo vencida.
app.get("/api/student/payment-info", requireAuth, async (req, res) => {
  try {
    const s = await getPaymentSettings();
    res.json({ success: true, payment: s, access: (req as any).access });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudieron cargar los datos de pago." });
  }
});

// GET /api/student/class/:classKey - detalle con control de acceso por grupo
app.get("/api/student/class/:classKey", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    if (!(await requireTrialContent(req, res, "class", String(req.params.classKey)))) return;
    const cls = await getClassForStudent(user.id, String(req.params.classKey));
    if (!cls) {
      audit(req, "access_denied", "class", req.params.classKey);
      return res.status(403).json({ success: false, message: "No tienes acceso a esta clase." });
    }
    res.json({ success: true, class: cls });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo cargar la clase." });
  }
});

// ============================================================
// ADMIN: GRUPOS 👥 (crea/editar/eliminar/activar/alumnos/contenido)
// Todas las rutas /api/admin ya fueron cerradas para Railway por el
// middleware registrado junto a requireAdmin.
// ============================================================

app.get("/api/admin/login-images", requireAdmin, async (_req, res) => {
  try {
    const ready = await isLoginVisualAssetStorageReady();
    const assets = ready ? await listLoginVisualAssets() : [];
    res.json({ success: true, ready, assets });
  } catch (err) {
    console.error("[admin/login-images GET]", err);
    res.status(500).json({ success: false, message: "No se pudo cargar el gestor de imágenes." });
  }
});

app.put("/api/admin/login-images/:assetKey", requireAdmin, async (req, res) => {
  try {
    const assetKey = String(req.params.assetKey || "");
    if (!LOGIN_IMAGE_KEYS.has(assetKey)) return res.status(400).json({ success: false, message: "Imagen no permitida." });
    if (!(await isLoginVisualAssetStorageReady())) {
      return res.status(503).json({ success: false, message: "Falta ejecutar sql/login_visual_assets_migration.sql en Supabase." });
    }
    const image = parseLoginImageDataUrl(req.body?.dataUrl);
    if (!image) {
      return res.status(400).json({ success: false, message: "Usa una imagen JPG, PNG o WebP válida de hasta 2.5 MB." });
    }
    await saveLoginVisualAsset(assetKey, image.contentType, image.data);
    audit(req, "login_image.update", "login_visual_assets", assetKey, { contentType: image.contentType, bytes: image.data.length });
    res.json({ success: true, url: `/api/public/login-images/${assetKey}?v=${Date.now()}` });
  } catch (err) {
    console.error("[admin/login-images PUT]", err);
    res.status(500).json({ success: false, message: "No se pudo guardar la imagen." });
  }
});

app.delete("/api/admin/login-images/:assetKey", requireAdmin, async (req, res) => {
  try {
    const assetKey = String(req.params.assetKey || "");
    if (!LOGIN_IMAGE_KEYS.has(assetKey)) return res.status(400).json({ success: false, message: "Imagen no permitida." });
    if (!(await isLoginVisualAssetStorageReady())) {
      return res.status(503).json({ success: false, message: "Falta ejecutar sql/login_visual_assets_migration.sql en Supabase." });
    }
    await deleteLoginVisualAsset(assetKey);
    audit(req, "login_image.restore_default", "login_visual_assets", assetKey);
    res.json({ success: true });
  } catch (err) {
    console.error("[admin/login-images DELETE]", err);
    res.status(500).json({ success: false, message: "No se pudo restaurar la imagen." });
  }
});

// Descarga manual de un respaldo lógico. Se mantiene en el panel local y
// nunca entrega credenciales ni sesiones; sirve como una copia adicional
// antes de cambios administrativos importantes.
app.get("/api/admin/backup", requireAdmin, async (req, res) => {
  try {
    const backup = await buildAdminBackup();
    audit(req, "backup.export", "system", undefined, { unavailable: backup.unavailable });
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Disposition", `attachment; filename="cayces-premium-respaldo-${new Date().toISOString().slice(0, 10)}.json"`);
    res.json({ success: true, ...backup });
  } catch (err) {
    console.error("[admin/backup GET]", err);
    res.status(500).json({ success: false, message: "No se pudo preparar el respaldo." });
  }
});

// ===== ADMIN: PRUEBAS GRATUITAS =====
app.get("/api/admin/free-trials", requireAdmin, async (req, res) => {
  try {
    const ready = await isFreeTrialStorageReady();
    if (!ready) return res.json({ success: true, ready: false, trials: [], settings: null, options: {} });
    const search = req.query.search ? String(req.query.search) : "";
    const status = req.query.status ? String(req.query.status) : "";
    const from = req.query.from ? String(req.query.from) : "";
    const to = req.query.to ? String(req.query.to) : "";
    const [trials, settings, classes, decks, topics, h5p, banqueo, exams, usersRows] = await Promise.all([
      listFreeTrialAccounts({ search, status, from, to }),
      getFreeTrialSettings(),
      adminListClasses(),
      listFlashcardDecksAdmin(),
      listClinicalTopicsAdmin(),
      listH5PAdmin(),
      adminListBanqueoSessions(),
      listGlobalExams(),
      getPool().execute(`SELECT u.id, u.full_name, u.email, u.phone, (u.role = 'admin') AS is_admin, c.name AS career_name FROM users u LEFT JOIN careers c ON c.id = u.career_id ORDER BY u.full_name ASC`),
    ]);
    res.json({
      success: true, ready, trials, settings,
      options: {
        users: (usersRows[0] as any[]) || [], classes, decks, topics, h5p, banqueo,
        exams: [{ examKey: "__simulacro__", title: "Simulacro oficial ENCAPS" }, ...exams],
      },
    });
  } catch (err) {
    console.error("[admin/free-trials GET]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar las pruebas gratuitas." });
  }
});

app.put("/api/admin/free-trials/settings", requireAdmin, async (req, res) => {
  try {
    await saveFreeTrialSettings(req.body || {});
    audit(req, "free_trial.settings", "free_trial_settings", "default");
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || "No se pudo guardar la configuración." });
  }
});

app.put("/api/admin/free-trials/:userId", requireAdmin, async (req, res) => {
  try {
    await saveFreeTrialAccount(String(req.params.userId), req.body || {});
    audit(req, "free_trial.update", "free_trial_accounts", req.params.userId, { status: req.body?.status || "pending" });
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || "No se pudo actualizar la prueba." });
  }
});

app.get("/api/admin/groups", requireAdmin, async (req, res) => {
  try {
    const careerId = req.query.careerId ? String(req.query.careerId) : undefined;
    const groups = await listGroups(careerId);
    res.json({ success: true, groups });
  } catch (err) {
    console.error("[admin/groups GET ERROR]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar los grupos." });
  }
});

app.post("/api/admin/groups", requireAdmin, async (req, res) => {
  try {
    const { careerIds, careerId, name, description, status, startDate, endDate, imageUrl } = req.body || {};
    const selectedCareerIds = [...new Set((Array.isArray(careerIds) ? careerIds : [careerId]).map(String).filter(Boolean))];
    if (!selectedCareerIds.length || !name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: "Selecciona al menos una carrera y escribe el nombre del grupo." });
    }
    const created = await createGroup({
      careerIds: selectedCareerIds, name: String(name).trim(),
      description: description ? String(description) : "",
      status: status === "inactive" ? "inactive" : "active",
      startDate: startDate || null, endDate: endDate || null, imageUrl: imageUrl || null,
    });
    audit(req, "group.create", "career_groups", created.insertId, { name: String(name).trim(), careerIds: selectedCareerIds });
    res.json({ success: true, ...created });
  } catch (err: any) {
    if (String(err?.message || "").includes("Duplicate")) {
      return res.status(400).json({ success: false, message: "Ya existe un grupo con ese nombre en la carrera." });
    }
    res.status(500).json({ success: false, message: "No se pudo crear el grupo." });
  }
});

app.put("/api/admin/groups/:id", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    if (!id) return res.status(400).json({ success: false, message: "Grupo no válido." });
    const body = req.body || {};
    const payload: Record<string, any> = {};
    for (const k of ["name", "description", "status", "startDate", "endDate", "imageUrl", "careerIds"]) {
      if (k in body) payload[k] = body[k];
    }
    if ("careerIds" in payload && (!Array.isArray(payload.careerIds) || !payload.careerIds.length)) {
      return res.status(400).json({ success: false, message: "El grupo debe tener al menos una carrera." });
    }
    if ("status" in payload && !["active", "inactive"].includes(payload.status)) {
      return res.status(400).json({ success: false, message: "Estado no válido." });
    }
    await updateGroup(id, payload);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo actualizar el grupo." });
  }
});

app.delete("/api/admin/groups/:id", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    if (!id) return res.status(400).json({ success: false, message: "Grupo no válido." });
    await deleteGroup(id);
    audit(req, "group.delete", "career_groups", id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo eliminar el grupo." });
  }
});

app.post("/api/admin/groups/:id/status", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const status = req.body?.status === "inactive" ? "inactive" : "active";
    await setGroupStatus(id, status);
    res.json({ success: true, status });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo cambiar el estado." });
  }
});

app.get("/api/admin/groups/:id/students", requireAdmin, async (req, res) => {
  try {
    const students = await listGroupStudents(req.params.id);
    res.json({ success: true, students });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo cargar la lista de alumnos." });
  }
});

app.post("/api/admin/groups/:id/students", requireAdmin, async (req, res) => {
  try {
    const groupId = req.params.id;
    const userId = String(req.body?.userId || "");
    if (!groupId || !userId) return res.status(400).json({ success: false, message: "Datos incompletos." });
    await assignUserToGroup(userId, groupId);
    audit(req, "student.assign_group", "user_groups", userId, { groupId });
    res.json({ success: true, message: "Alumno agregado al grupo. Hereda los permisos del grupo." });
  } catch (err) {
    console.error("[assignUserToGroup ERROR /students]", err);
    const message = err instanceof Error ? err.message : "No se pudo asignar el alumno al grupo.";
    res.status(message.includes("carrera del alumno") ? 400 : 500).json({ success: false, message });
  }
});

// Cambiar alumno de grupo conservando historial (mismo user_id, nueva vigencia)
app.post("/api/admin/users/:id/group", requireAdmin, async (req, res) => {
  try {
    const userId = req.params.id;
    const groupId = String(req.body?.groupId || "");
    if (!userId || !groupId) return res.status(400).json({ success: false, message: "Datos incompletos." });
    await assignUserToGroup(userId, groupId);
    audit(req, "student.change_group", "user_groups", userId, { toGroupId: groupId });
    res.json({ success: true, message: "Grupo actualizado. El historial académico se conserva." });
  } catch (err) {
    console.error("[assignUserToGroup ERROR /group]", err);
    const message = err instanceof Error ? err.message : "No se pudo cambiar el grupo del alumno.";
    res.status(message.includes("carrera del alumno") ? 400 : 500).json({ success: false, message });
  }
});

app.delete("/api/admin/groups/:id/students/:userId", requireAdmin, async (req, res) => {
  try {
    await unassignUserFromGroup(req.params.userId);
    audit(req, "student.unassign_group", "user_groups", req.params.userId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo retirar al alumno." });
  }
});

app.get("/api/admin/groups/:id/content", requireAdmin, async (req, res) => {
  try {
    const content = await getGroupContent(req.params.id);
    res.json({ success: true, content });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo cargar el contenido del grupo." });
  }
});

app.put("/api/admin/groups/:id/content", requireAdmin, async (req, res) => {
  try {
    const groupId = req.params.id;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const clean = items
      .map((i: any) => ({
        classId: String(i.classId ?? "").trim(),
        canVideo: i.canVideo !== false, canSlides: i.canSlides !== false,
        canApuntes: i.canApuntes !== false, canBaseLegal: i.canBaseLegal !== false,
        canExam: i.canExam !== false,
      }))
      .filter((i: any) => i.classId.length > 0);
    await setGroupContent(groupId, clean);
    audit(req, "group.set_content", "group_class_access", groupId, { count: clean.length });
    res.json({ success: true, message: "Contenido del grupo actualizado." });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo guardar el contenido del grupo." });
  }
});

// ============================================================
// ADMIN: CONTENIDO 📚 (áreas y clases reales; sin datos demo)
// ============================================================

app.get("/api/admin/areas", requireAdmin, async (_req, res) => {
  try {
    res.json({ success: true, areas: await adminListAreas() });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudieron cargar las áreas." });
  }
});

app.post("/api/admin/areas", requireAdmin, async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ success: false, message: "El nombre del área es obligatorio." });
    const created = await adminCreateArea(name);
    res.json({ success: true, ...created });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo crear el área." });
  }
});

app.get("/api/admin/classes", requireAdmin, async (_req, res) => {
  try {
    res.json({ success: true, classes: await adminListClasses() });
  } catch (err) {
    console.error("[admin/classes GET ERROR]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar las clases." });
  }
});

app.get("/api/admin/classes/:key", requireAdmin, async (req, res) => {
  try {
    const cls = await adminGetClass(String(req.params.key));
    if (!cls) return res.status(404).json({ success: false, message: "Clase no encontrada." });
    res.json({ success: true, class: cls });
  } catch (err) {
    console.error("[adminGetClass ERROR]", req.params.key, err);
    res.status(500).json({ success: false, message: "No se pudo cargar la clase." });
  }
});

app.post("/api/admin/classes", requireAdmin, async (req, res) => {
  try {
    const p = req.body || {};
    if (!p.title || !String(p.title).trim()) {
      return res.status(400).json({ success: false, message: "El título de la clase es obligatorio." });
    }
    const thematicArea = normalizeClassThematicArea(p.thematicArea);
    if (!thematicArea) {
      return res.status(400).json({ success: false, message: "Selecciona una de las cinco áreas temáticas permitidas." });
    }
    p.thematicArea = thematicArea;
    const saved = await adminSaveClass(p);
    audit(req, p.classKey ? "class.update" : "class.create", "classes", saved.classKey, { title: p.title });
    res.json({ success: true, ...saved });
  } catch (err) {
    console.error("[adminSaveClass]", err);
    res.status(500).json({ success: false, message: "No se pudo guardar la clase." });
  }
});

app.put("/api/admin/classes/:key", requireAdmin, async (req, res) => {
  try {
    const p = { ...(req.body || {}), classKey: String(req.params.key) };
    const thematicArea = normalizeClassThematicArea(p.thematicArea);
    if (!thematicArea) {
      return res.status(400).json({ success: false, message: "Selecciona una de las cinco áreas temáticas permitidas." });
    }
    p.thematicArea = thematicArea;
    const saved = await adminSaveClass(p);
    res.json({ success: true, ...saved });
  } catch (err) {
    console.error("[adminUpdateClass]", err);
    res.status(500).json({ success: false, message: "No se pudo actualizar la clase." });
  }
});

app.delete("/api/admin/classes/:key", requireAdmin, async (req, res) => {
  try {
    await adminDeleteClass(String(req.params.key));
    audit(req, "class.delete", "classes", req.params.key);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo eliminar la clase." });
  }
});

// ============================================================
// CPANEL: ALUMNOS · SIMULACROS · RECURSOS · CMS
// (todas bajo el gate /api/admin: solo en modo panel privado)
// ============================================================

// Aprobar un registro pendiente como INSCRITO o DEMO 48 h (y asignarle grupo).
app.post("/api/admin/users/:id/approve", requireAdmin, async (req, res) => {
  try {
    const mode = req.body?.mode === "demo" ? "demo" : "inscrito";
    const r = await approveUser(String(req.params.id), mode, req.body?.groupId ? String(req.body.groupId) : null);
    audit(req, `user.approve_${mode}`, "users", req.params.id, { group: r.assignedGroup });
    res.json({ success: true, mode, assignedGroup: r.assignedGroup, demoHours: DEMO_HOURS });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo aprobar al usuario." });
  }
});

// Cambiar tipo de acceso: convertir demo en inscrito, o (re)iniciar/extender una demo.
app.post("/api/admin/users/:id/access", requireAdmin, async (req, res) => {
  try {
    const mode = req.body?.mode === "demo" ? "demo" : "full";
    await setUserAccess(String(req.params.id), mode, Number(req.body?.hours) || undefined);
    audit(req, `user.access_${mode}`, "users", req.params.id, { hours: req.body?.hours });
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo cambiar el acceso." });
  }
});

// Datos de pago del panel de demo vencida
app.get("/api/admin/payment-settings", requireAdmin, async (_req, res) => {
  try { res.json({ success: true, payment: await getPaymentSettings() }); }
  catch { res.status(500).json({ success: false, message: "No se pudieron cargar los datos de pago." }); }
});
app.post("/api/admin/payment-settings", express.json({ limit: "4mb" }), requireAdmin, async (req, res) => {
  try {
    const qr = String(req.body?.payment_yape_qr || "");
    if (qr && !/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(qr) && !/^https:\/\//.test(qr) && !/^\/brand\/[a-z0-9._-]+$/i.test(qr)) {
      return res.status(400).json({ success: false, message: "El QR debe ser una imagen PNG, JPG o WEBP." });
    }
    await saveAppSettings(req.body || {}, PAYMENT_SETTING_KEYS);
    audit(req, "settings.payment_update", "app_settings", "payment");
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudieron guardar los datos de pago." }); }
});

// Cohortes (agrupan varios grupos, de distintas carreras)
app.get("/api/admin/cohorts", requireAdmin, async (_req, res) => {
  try { res.json({ success: true, cohorts: await listCohorts() }); }
  catch { res.status(500).json({ success: false, message: "No se pudieron cargar las cohortes." }); }
});
app.post("/api/admin/cohorts", requireAdmin, async (req, res) => {
  try { const r = await saveCohort(req.body || {}); audit(req, "cohort.save", "cohorts", r.id); res.json({ success: true, ...r }); }
  catch (err: any) { res.status(400).json({ success: false, message: err?.message || "No se pudo guardar la cohorte." }); }
});
app.delete("/api/admin/cohorts/:id", requireAdmin, async (req, res) => {
  try { await deleteCohort(String(req.params.id)); audit(req, "cohort.delete", "cohorts", req.params.id); res.json({ success: true }); }
  catch { res.status(500).json({ success: false, message: "No se pudo eliminar la cohorte." }); }
});

app.put("/api/admin/users/:id/status", requireAdmin, async (req, res) => {
  try {
    const status = String(req.body?.status || "");
    if (!["pending", "active", "blocked"].includes(status)) {
      return res.status(400).json({ success: false, message: "Estado no válido." });
    }
    await setUserStatus(req.params.id, status as any);
    audit(req, "user.set_status", "users", req.params.id, { status });
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo cambiar el estado." }); }
});

app.get("/api/admin/users/:id/detail", requireAdmin, async (req, res) => {
  try {
    const detail = await getUserDetail(req.params.id);
    if (!detail) return res.status(404).json({ success: false, message: "Alumno no encontrado." });
    res.json({ success: true, detail });
  } catch { res.status(500).json({ success: false, message: "No se pudo cargar el detalle." }); }
});

app.get("/api/admin/simulacro", requireAdmin, async (_req, res) => {
  try {
    const questions = await listSimulacroQuestions();
    res.json({ success: true, questions, count: questions.length });
  } catch { res.status(500).json({ success: false, message: "No se pudo cargar el banco." }); }
});

app.post("/api/admin/simulacro/questions", requireAdmin, async (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [req.body];
    const r = await addSimulacroQuestions(items);
    audit(req, "simulacro.add_questions", "simulacro_questions", null, { inserted: r.inserted, updated: r.updated });
    res.json({ success: true, ...r });
  } catch { res.status(500).json({ success: false, message: "No se pudieron guardar las preguntas." }); }
});

app.delete("/api/admin/simulacro/questions/:key", requireAdmin, async (req, res) => {
  try {
    await deleteSimulacroQuestion(String(req.params.key));
    audit(req, "simulacro.delete_question", "simulacro_questions", req.params.key);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo eliminar." }); }
});

app.get("/api/admin/exams-global", requireAdmin, async (_req, res) => {
  try { res.json({ success: true, exams: await listGlobalExams() }); }
  catch { res.status(500).json({ success: false, message: "No se pudieron cargar." }); }
});
app.get("/api/admin/exams-global/:key", requireAdmin, async (req, res) => {
  try {
    const exam = await getGlobalExam(String(req.params.key));
    if (!exam) return res.status(404).json({ success: false, message: "Simulacro no encontrado." });
    res.json({ success: true, exam });
  } catch (err) {
    console.error("[exams-global GET :key]", err);
    res.status(500).json({ success: false, message: "No se pudo cargar el simulacro." });
  }
});
app.post("/api/admin/exams-global/:key/meta", requireAdmin, async (req, res) => {
  try {
    const { status, audienceCareerId } = req.body || {};
    await setGlobalExamMeta(String(req.params.key), {
      status: status === undefined ? undefined : String(status),
      audienceCareerId: audienceCareerId === undefined ? undefined : (audienceCareerId ? String(audienceCareerId) : null),
    });
    audit(req, "exam_global.meta", "exams", req.params.key, { status, audienceCareerId });
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo actualizar el simulacro." }); }
});
app.post("/api/admin/exams-global", requireAdmin, async (req, res) => {
  try {
    const r = await saveGlobalExam(req.body || {});
    audit(req, "exam_global.save", "exams", r.examKey, { title: req.body?.title });
    res.json({ success: true, ...r });
  } catch (err) {
    console.error("[exams-global POST ERROR]", err);
    res.status(500).json({ success: false, message: "No se pudo guardar el simulacro." });
  }
});
app.delete("/api/admin/exams-global/:key", requireAdmin, async (req, res) => {
  try { await deleteGlobalExam(String(req.params.key)); audit(req, "exam_global.delete", "exams", req.params.key); res.json({ success: true }); }
  catch { res.status(500).json({ success: false, message: "No se pudo eliminar." }); }
});

const crudRoutes = (
  listFn: () => Promise<any>,
  saveFn: (p: any) => Promise<any>,
  deleteFn: (k: string) => Promise<any>,
  label: string,
  entity: string
) => ({
  list: async (_req: express.Request, res: express.Response) => {
    try { res.json({ success: true, items: await listFn() }); }
    catch (err) { console.error(`[admin/${entity} LIST ERROR]`, err); res.status(500).json({ success: false, message: `No se pudieron cargar los ${label}.` }); }
  },
  save: async (req: express.Request, res: express.Response) => {
    try {
      const r = await saveFn(req.body || {});
      audit(req, `${entity}.save`, entity, (r as any)[`${entity}Key`] || (r as any).slug || (r as any).libraryKey || (r as any).contentKey || (r as any).deckKey);
      res.json({ success: true, ...r });
    } catch (err) { console.error(`[admin/${entity} SAVE ERROR]`, err); res.status(500).json({ success: false, message: `No se pudo guardar ${label}.` }); }
  },
  remove: async (req: express.Request, res: express.Response) => {
    try { await deleteFn(String(req.params.key)); audit(req, `${entity}.delete`, entity, req.params.key); res.json({ success: true }); }
    catch (err) { console.error(`[admin/${entity} DELETE ERROR]`, err); res.status(500).json({ success: false, message: `No se pudo eliminar ${label}.` }); }
  },
});

const libraryRoutes = crudRoutes(listLibraryAdmin, saveLibraryItem, deleteLibraryItem, "recurso de biblioteca", "library");
app.get("/api/admin/library", requireAdmin, libraryRoutes.list);
app.post("/api/admin/library", requireAdmin, libraryRoutes.save);
app.delete("/api/admin/library/:key", requireAdmin, libraryRoutes.remove);

const h5pRoutes = crudRoutes(listH5PAdmin, saveH5PContent, deleteH5PContent, "contenido H5P", "h5p");
app.get("/api/admin/h5p", requireAdmin, h5pRoutes.list);
app.post("/api/admin/h5p", requireAdmin, h5pRoutes.save);
app.delete("/api/admin/h5p/:key", requireAdmin, h5pRoutes.remove);

// ===== Área temática de la semana (Mis clases) =====
// La marca el director desde su propia cuenta dentro del aula (no requiere el panel local).
app.get("/api/area-semana", requireAuth, async (_req, res) => {
  try {
    const s = await getAppSettings(["mis_clases_area_semana"]);
    res.json({ success: true, area: s.mis_clases_area_semana || null });
  } catch {
    res.json({ success: true, area: null });
  }
});

app.post("/api/area-semana", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    if (user?.role !== "admin") return res.status(403).json({ success: false, message: "Solo el administrador puede cambiar el área de la semana." });
    const area = req.body?.area ? String(req.body.area).slice(0, 120) : "";
    await getPool().execute(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES ('mis_clases_area_semana', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [area]
    );
    res.json({ success: true, area: area || null });
  } catch {
    res.status(500).json({ success: false, message: "No se pudo guardar el área de la semana." });
  }
});

// ===== Normateca MINSA (recursos H5P alojados en Cloudflare R2) =====
// El catálogo vive en R2 (normateca.json). La configuración del director
// (eliminados, ocultos y carreras con acceso) se guarda en app_settings.
const NORMATECA_BASE = process.env.NORMATECA_BASE || "https://pub-4d8814e230ee4088ba774ab96135a11e.r2.dev";
type NormatecaConf = Record<string, { deleted?: boolean; hidden?: boolean; careers?: string[] }>;
let normatecaCache: { at: number; recursos: any[] } | null = null;

async function getNormatecaCatalog(): Promise<any[]> {
  if (normatecaCache && Date.now() - normatecaCache.at < 10 * 60 * 1000) return normatecaCache.recursos;
  const r = await fetch(`${NORMATECA_BASE}/normateca.json`);
  if (!r.ok) throw new Error(`Catálogo no disponible (${r.status})`);
  const data: any = await r.json();
  const recursos = Array.isArray(data?.recursos) ? data.recursos : [];
  normatecaCache = { at: Date.now(), recursos };
  return recursos;
}

async function getNormatecaConf(): Promise<NormatecaConf> {
  const s = await getAppSettings(["normateca_config"]);
  try { return JSON.parse(s.normateca_config || "{}") || {}; } catch { return {}; }
}

app.get("/api/normateca", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const isAdmin = user?.role === "admin";
    const career = String(user?.career_slug || "");
    const [catalog, conf] = await Promise.all([getNormatecaCatalog(), getNormatecaConf()]);
    const recursos = catalog.filter((r: any) => {
      const c = conf[String(r.id)] || {};
      if (c.deleted) return false;
      if (isAdmin) return true;
      if (c.hidden) return false;
      return !c.careers?.length || c.careers.includes(career);
    });
    res.json({ success: true, base: NORMATECA_BASE, recursos });
  } catch (err: any) {
    res.status(502).json({ success: false, message: "No se pudo cargar la Normateca." });
  }
});

app.get("/api/admin/normateca", requireAdmin, async (_req, res) => {
  try {
    normatecaCache = null;
    const [recursos, config] = await Promise.all([getNormatecaCatalog(), getNormatecaConf()]);
    res.json({ success: true, base: NORMATECA_BASE, recursos, config });
  } catch (err: any) {
    res.status(502).json({ success: false, message: err?.message || "No se pudo cargar la Normateca." });
  }
});

app.post("/api/admin/normateca", requireAdmin, async (req, res) => {
  try {
    const input = req.body?.config;
    if (!input || typeof input !== "object") return res.status(400).json({ success: false, message: "Configuración inválida." });
    const clean: NormatecaConf = {};
    for (const [id, v] of Object.entries(input as Record<string, any>)) {
      if (!/^\d+$/.test(id) || !v || typeof v !== "object") continue;
      const careers = Array.isArray(v.careers) ? v.careers.map(String).filter((s: string) => /^[a-z0-9-]{1,60}$/.test(s)) : [];
      if (!v.deleted && !v.hidden && !careers.length) continue;
      clean[id] = { ...(v.deleted ? { deleted: true } : {}), ...(v.hidden ? { hidden: true } : {}), ...(careers.length ? { careers } : {}) };
    }
    await getPool().execute(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES ('normateca_config', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [JSON.stringify(clean)]
    );
    res.json({ success: true, config: clean });
  } catch (err: any) {
    res.status(500).json({ success: false, message: "No se pudo guardar la configuración de la Normateca." });
  }
});

const deckRoutes = crudRoutes(listDecksAdmin, saveDeck, deleteDeck, "mazo de flashcards", "deck");
app.get("/api/admin/decks", requireAdmin, deckRoutes.list);
app.post("/api/admin/decks", requireAdmin, deckRoutes.save);
app.delete("/api/admin/decks/:key", requireAdmin, deckRoutes.remove);

// Flashcard Topics
app.get("/api/admin/flashcard-topics", requireAdmin, async (req, res) => {
  try {
    const careerId = req.query.careerId as string | undefined;
    const thematicArea = req.query.thematicArea as string | undefined;
    const topics = await listFlashcardTopics(careerId, thematicArea);
    res.json({ success: true, topics });
  } catch (err) {
    console.error("[admin/flashcard-topics LIST]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar los temas." });
  }
});
app.post("/api/admin/flashcard-topics", requireAdmin, async (req, res) => {
  try {
    const r = await createFlashcardTopic(req.body || {});
    audit(req, "flashcard_topic.create", "flashcard_topics", r.id, { name: req.body?.name });
    res.json({ success: true, ...r });
  } catch (err) {
    console.error("[admin/flashcard-topics CREATE]", err);
    res.status(500).json({ success: false, message: "No se pudo crear el tema." });
  }
});
app.put("/api/admin/flashcard-topics/:id", requireAdmin, async (req, res) => {
  try {
    await updateFlashcardTopic(String(req.params.id), req.body || {});
    audit(req, "flashcard_topic.update", "flashcard_topics", req.params.id, req.body);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo actualizar el tema." }); }
});
app.delete("/api/admin/flashcard-topics/:id", requireAdmin, async (req, res) => {
  try {
    await deleteFlashcardTopic(String(req.params.id));
    audit(req, "flashcard_topic.delete", "flashcard_topics", req.params.id);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo eliminar el tema." }); }
});

// ===== ADMIN: NUEVO SISTEMA DE FLASHCARDS (SIN GIFT) =====

// Flashcard Topics (Admin - new functions)
app.get("/api/admin/flashcard-topics", requireAdmin, async (req, res) => {
  try {
    const careerId = req.query.careerId as string | undefined;
    const thematicArea = req.query.thematicArea as string | undefined;
    const topics = await listFlashcardTopicsAdmin(careerId, thematicArea);
    res.json({ success: true, topics });
  } catch (err) {
    console.error("[admin/flashcard-topics LIST]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar los temas." });
  }
});
app.post("/api/admin/flashcard-topics", requireAdmin, async (req, res) => {
  try {
    const r = await createFlashcardTopicAdmin(req.body || {});
    audit(req, "flashcard_topic.create", "flashcard_topics", r.id, { name: req.body?.name });
    res.json({ success: true, ...r });
  } catch (err) {
    console.error("[admin/flashcard-topics CREATE]", err);
    res.status(500).json({ success: false, message: "No se pudo crear el tema." });
  }
});
app.put("/api/admin/flashcard-topics/:id", requireAdmin, async (req, res) => {
  try {
    await updateFlashcardTopicAdmin(String(req.params.id), req.body || {});
    audit(req, "flashcard_topic.update", "flashcard_topics", req.params.id, req.body);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo actualizar el tema." }); }
});
app.delete("/api/admin/flashcard-topics/:id", requireAdmin, async (req, res) => {
  try {
    await deleteFlashcardTopicAdmin(String(req.params.id));
    audit(req, "flashcard_topic.delete", "flashcard_topics", req.params.id);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo eliminar el tema." }); }
});

// Flashcard Decks (Admin)
app.get("/api/admin/flashcard-decks", requireAdmin, async (req, res) => {
  try {
    const topicId = req.query.topicId as string | undefined;
    const decks = await listFlashcardDecksAdmin(topicId);
    res.json({ success: true, decks });
  } catch (err) {
    console.error("[admin/flashcard-decks LIST]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar los mazos." });
  }
});
app.post("/api/admin/flashcard-decks", requireAdmin, async (req, res) => {
  try {
    const r = await createFlashcardDeckAdmin(req.body || {});
    audit(req, "flashcard_deck.create", "flashcard_decks", r.id, { title: req.body?.title });
    res.json({ success: true, ...r });
  } catch (err) {
    console.error("[admin/flashcard-decks CREATE]", err);
    res.status(500).json({ success: false, message: "No se pudo crear el mazo." });
  }
});
app.put("/api/admin/flashcard-decks/:id", requireAdmin, async (req, res) => {
  try {
    await updateFlashcardDeckAdmin(String(req.params.id), req.body || {});
    audit(req, "flashcard_deck.update", "flashcard_decks", req.params.id, req.body);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo actualizar el mazo." }); }
});
app.delete("/api/admin/flashcard-decks/:id", requireAdmin, async (req, res) => {
  try {
    await deleteFlashcardDeckAdmin(String(req.params.id));
    audit(req, "flashcard_deck.delete", "flashcard_decks", req.params.id);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo eliminar el mazo." }); }
});

// Flashcards (Admin)
app.get("/api/admin/flashcard-decks/:deckId/cards", requireAdmin, async (req, res) => {
  try {
    const deckId = String(req.params.deckId);
    const cards = await listFlashcardsAdmin(deckId);
    res.json({ success: true, cards });
  } catch (err) {
    console.error("[admin/flashcards LIST]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar las flashcards." });
  }
});
app.post("/api/admin/flashcard-decks/:deckId/cards", requireAdmin, async (req, res) => {
  try {
    const deckId = String(req.params.deckId);
    const r = await createFlashcardAdmin({ ...req.body, deckId });
    audit(req, "flashcard.create", "flashcards", r.id, { question: req.body?.question });
    res.json({ success: true, ...r });
  } catch (err) {
    console.error("[admin/flashcards CREATE]", err);
    res.status(500).json({ success: false, message: "No se pudo crear la flashcard." });
  }
});
app.put("/api/admin/flashcards/:id", requireAdmin, async (req, res) => {
  try {
    await updateFlashcardAdmin(String(req.params.id), req.body || {});
    audit(req, "flashcard.update", "flashcards", req.params.id, req.body);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo actualizar la flashcard." }); }
});
app.delete("/api/admin/flashcards/:id", requireAdmin, async (req, res) => {
  try {
    await deleteFlashcardAdmin(String(req.params.id));
    audit(req, "flashcard.delete", "flashcards", req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error("[admin/flashcards DELETE]", err);
    res.status(500).json({ success: false, message: "No se pudo eliminar la flashcard." });
  }
});

// ===== STUDENT: NUEVO SISTEMA DE FLASHCARDS =====

// Flashcard Topics (Student)
app.get("/api/student/flashcard-topics", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const topics = await listFlashcardTopicsForStudent(user.id);
    res.json({ success: true, topics });
  } catch (err) {
    console.error("[student/flashcard-topics]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar los temas." });
  }
});

// Flashcard Decks (Student)
app.get("/api/student/flashcard-decks", requireAuth, async (req, res) => {
  try {
    const topicId = req.query.topicId as string;
    if (!topicId) return res.status(400).json({ success: false, message: "topicId requerido." });
    const decks = await listFlashcardDecksForStudent(topicId);
    res.json({ success: true, decks });
  } catch (err) {
    console.error("[student/flashcard-decks]", err);
    res.status(500).json({ success: false, message: "No se pudieron cargar los mazos." });
  }
});

// Flashcard Deck with Cards (Student)
app.get("/api/student/flashcard-deck/:deckKey", requireAuth, async (req, res) => {
  try {
    const deckKey = String(req.params.deckKey);
    if (!(await requireTrialContent(req, res, "flashcard", deckKey))) return;
    const deck = await getFlashcardDeckWithCards(deckKey);
    if (!deck) return res.status(404).json({ success: false, message: "Mazo no encontrado." });
    if (deck.cards.length === 0) {
      return res.status(400).json({ success: false, message: "Este mazo no tiene flashcards activas todavía." });
    }
    res.json({ success: true, deck });
  } catch (err) {
    console.error("[student/flashcard-deck]", err);
    res.status(500).json({ success: false, message: "No se pudo cargar el mazo." });
  }
});

// Flashcard Attempt (Student)
app.post("/api/student/flashcard-start/:deckKey", requireAuth, async (req, res) => {
  try {
    const deckKey = String(req.params.deckKey);
    const user = (req as any).authUser;
    if (!(await requireTrialContent(req, res, "flashcard", deckKey))) return;
    const result = await startFlashcardAttempt(user.id, deckKey);
    if (result.error) return res.status(400).json({ success: false, message: result.error });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[student/flashcard-start]", err);
    res.status(500).json({ success: false, message: "No se pudo iniciar el intento." });
  }
});
app.post("/api/student/flashcard-answer", requireAuth, async (req, res) => {
  try {
    const result = await answerFlashcard(req.body || {});
    if (result.error) return res.status(400).json({ success: false, message: result.error });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[student/flashcard-answer]", err);
    res.status(500).json({ success: false, message: "Error al procesar la respuesta." });
  }
});
app.post("/api/student/flashcard-finish/:attemptId", requireAuth, async (req, res) => {
  try {
    const attemptId = String(req.params.attemptId);
    const result = await finishFlashcardAttempt(attemptId);
    if (result.error) return res.status(400).json({ success: false, message: result.error });
    res.json({ success: true, ...result });
  } catch (err) {
    console.error("[student/flashcard-finish]", err);
    res.status(500).json({ success: false, message: "Error al finalizar el intento." });
  }
});

// Flashcard Progress (SM-2)
app.get("/api/student/flashcard-progress/:flashcardId", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const progress = await getFlashcardProgress(user.id, String(req.params.flashcardId));
    res.json({ success: true, progress });
  } catch (err) {
    console.error("[student/flashcard-progress]", err);
    res.status(500).json({ success: false, message: "Error al cargar progreso." });
  }
});
app.post("/api/student/flashcard-progress/:flashcardId", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const { known } = req.body || {};
    const progress = await updateFlashcardProgress(user.id, String(req.params.flashcardId), known);
    res.json({ success: true, progress });
  } catch (err) {
    console.error("[student/flashcard-progress UPDATE]", err);
    res.status(500).json({ success: false, message: "Error al actualizar progreso." });
  }
});

const clinicalRoutes = crudRoutes(listClinicalBatchesAdmin, saveClinicalBatch, deleteClinicalBatch, "lote de casos clínicos", "clinical");
app.get("/api/admin/clinical", requireAdmin, clinicalRoutes.list);
app.post("/api/admin/clinical", requireAdmin, clinicalRoutes.save);
app.delete("/api/admin/clinical/:slug", requireAdmin, clinicalRoutes.remove);

// ===== ADMIN: CASOS CLÍNICOS - TEMAS =====
app.get("/api/admin/clinical-topics", requireAdmin, async (req, res) => {
  try {
    const careerId = req.query.careerId ? String(req.query.careerId) : undefined;
    const thematicArea = req.query.thematicArea ? String(req.query.thematicArea) : undefined;
    const topics = await listClinicalTopicsAdmin(careerId, thematicArea);
    res.json({ success: true, topics });
  } catch (err) { console.error("[admin/clinical-topics]", err); res.status(500).json({ success: false }); }
});
app.post("/api/admin/clinical-topics", requireAdmin, async (req, res) => {
  try {
    const { careerId, thematicArea, name } = req.body || {};
    if (!thematicArea || !name) return res.status(400).json({ success: false, message: "Área y nombre son obligatorios." });
    const r = await createClinicalTopic({ ...req.body, careerId: careerId ? String(careerId) : null });
    audit(req, "clinical_topic.create", "clinical_topics", r.id, { name });
    res.json({ success: true, id: r.id });
  } catch (err) { console.error("[admin/clinical-topics CREATE]", err); res.status(500).json({ success: false }); }
});
app.put("/api/admin/clinical-topics/:id", requireAdmin, async (req, res) => {
  try {
    await updateClinicalTopic(req.params.id, req.body);
    audit(req, "clinical_topic.update", "clinical_topics", req.params.id, req.body);
    res.json({ success: true });
  } catch (err) { console.error("[admin/clinical-topics UPDATE]", err); res.status(500).json({ success: false }); }
});
app.delete("/api/admin/clinical-topics/:id", requireAdmin, async (req, res) => {
  try {
    await deleteClinicalTopic(req.params.id);
    audit(req, "clinical_topic.delete", "clinical_topics", req.params.id);
    res.json({ success: true });
  } catch (err) { console.error("[admin/clinical-topics DELETE]", err); res.status(500).json({ success: false }); }
});

// ===== ADMIN: CASOS CLÍNICOS - PREGUNTAS =====
app.get("/api/admin/clinical-questions/:topicId", requireAdmin, async (req, res) => {
  try {
    const questions = await listClinicalQuestionsAdmin(req.params.topicId);
    res.json({ success: true, questions });
  } catch (err) { console.error("[admin/clinical-questions]", err); res.status(500).json({ success: false }); }
});
app.post("/api/admin/clinical-questions/:topicId", requireAdmin, async (req, res) => {
  try {
    const { questions } = req.body || {};
    if (!Array.isArray(questions) || questions.length === 0) return res.status(400).json({ success: false, message: "Se requiere un array de preguntas." });
    const inserted = await saveClinicalQuestions(req.params.topicId, questions);
    audit(req, "clinical_questions.import", "clinical_questions", req.params.topicId, { count: inserted });
    res.json({ success: true, inserted });
  } catch (err) { console.error("[admin/clinical-questions IMPORT]", err); res.status(500).json({ success: false }); }
});
app.delete("/api/admin/clinical-questions/:id", requireAdmin, async (req, res) => {
  try {
    await deleteClinicalQuestion(req.params.id);
    audit(req, "clinical_question.delete", "clinical_questions", req.params.id);
    res.json({ success: true });
  } catch (err) { console.error("[admin/clinical-questions DELETE]", err); res.status(500).json({ success: false }); }
});

// ===== ALUMNO: CASOS CLÍNICOS =====
app.get("/api/student/clinical-topics", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const topics = await getClinicalTopicsForStudent(user.id);
    res.json({ success: true, topics });
  } catch (err) { console.error("[student/clinical-topics]", err); res.status(500).json({ success: false }); }
});
app.get("/api/student/clinical-stats/:topicId", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const stats = await getStudentClinicalStats(user.id, req.params.topicId);
    res.json({ success: true, stats });
  } catch (err) { console.error("[student/clinical-stats]", err); res.status(500).json({ success: false }); }
});
app.post("/api/student/clinical-start/:topicId", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    if (!(await requireTrialContent(req, res, "clinical", String(req.params.topicId)))) return;
    const result = await startClinicalAttempt(user.id, req.params.topicId);
    if ((result as any).error) return res.status(400).json({ success: false, message: (result as any).error });
    res.json({ success: true, ...result });
  } catch (err) { console.error("[student/clinical-start]", err); res.status(500).json({ success: false }); }
});
app.post("/api/student/clinical-answer", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const { attemptId, questionId, selectedAnswer, timeSpentSeconds } = req.body || {};
    if (!attemptId || !questionId) return res.status(400).json({ success: false, message: "Faltan datos." });
    const result = await answerClinicalQuestion(user.id, attemptId, questionId, selectedAnswer ?? null, timeSpentSeconds || 0);
    if ((result as any).error) return res.status(400).json({ success: false, message: (result as any).error });
    res.json({ success: true, ...result });
  } catch (err) { console.error("[student/clinical-answer]", err); res.status(500).json({ success: false }); }
});
app.post("/api/student/clinical-finish/:attemptId", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const result = await finishClinicalAttempt(user.id, req.params.attemptId);
    if ((result as any).error) return res.status(400).json({ success: false, message: (result as any).error });
    res.json({ success: true, ...result });
  } catch (err) { console.error("[student/clinical-finish]", err); res.status(500).json({ success: false }); }
});
app.get("/api/student/clinical-history", requireAuth, async (req, res) => {
  try {
    const user = (req as any).authUser;
    const history = await getStudentClinicalHistory(user.id);
    res.json({ success: true, history });
  } catch (err) { console.error("[student/clinical-history]", err); res.status(500).json({ success: false }); }
});

app.get("/api/admin/cms", requireAdmin, async (_req, res) => {
  try { res.json({ success: true, ...(await getCmsAdmin()) }); }
  catch { res.status(500).json({ success: false, message: "No se pudo cargar el CMS." }); }
});
app.put("/api/admin/cms/banner", requireAdmin, async (req, res) => {
  try { await updateCmsBanner(req.body || {}); audit(req, "cms.banner", "dashboard_banner"); res.json({ success: true }); }
  catch { res.status(500).json({ success: false, message: "No se pudo guardar." }); }
});
app.put("/api/admin/cms/messages", requireAdmin, async (req, res) => {
  try { await updateCmsMessages(req.body || {}); audit(req, "cms.messages", "dashboard_messages"); res.json({ success: true }); }
  catch { res.status(500).json({ success: false, message: "No se pudo guardar." }); }
});
app.put("/api/admin/cms/next", requireAdmin, async (req, res) => {
  try { await updateCmsNextActivity(req.body || {}); audit(req, "cms.next_activity", "next_activity"); res.json({ success: true }); }
  catch { res.status(500).json({ success: false, message: "No se pudo guardar." }); }
});

// ===== CPANEL ERP v2 =====
app.post("/api/admin/users/bulk", requireAdmin, async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const r = await bulkCreateUsers(rows);
    audit(req, "users.bulk_create", "users", null, { created: r.created, errors: r.errors.length });
    res.json({ success: true, ...r });
  } catch { res.status(500).json({ success: false, message: "Error en importación." }); }
});

app.put("/api/admin/users/:id/edit", requireAdmin, async (req, res) => {
  try {
    const d = req.body || {};
    if (d.role && !["admin", "student"].includes(d.role)) return res.status(400).json({ success: false, message: "Rol no válido." });
    if (d.status && !["pending", "active", "blocked"].includes(d.status)) return res.status(400).json({ success: false, message: "Estado no válido." });
    await adminUpdateUser(req.params.id, d);
    audit(req, "user.edit", "users", req.params.id, d);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo actualizar el usuario." }); }
});

app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const me = (req as any).authUser;
    if (me.id === id) return res.status(400).json({ success: false, message: "No puedes eliminar tu propia cuenta." });
    await adminDeleteUser(id);
    audit(req, "user.delete", "users", id);
    res.json({ success: true });
  } catch { res.status(500).json({ success: false, message: "No se pudo eliminar el usuario." }); }
});

app.post("/api/admin/groups/:id/copy-content", requireAdmin, async (req, res) => {
  try {
    const target = String(req.body?.targetGroupId || "");
    if (!target) return res.status(400).json({ success: false, message: "Grupo destino requerido." });
    const r = await copyGroupContent(req.params.id, target);
    audit(req, "group.copy_content", "group_class_access", req.params.id, { targetGroupId: target, copied: r.copied });
    res.json({ success: true, ...r, message: `${r.copied} clases copiadas al grupo destino.` });
  } catch { res.status(500).json({ success: false, message: "No se pudo copiar la configuración." }); }
});

app.get("/api/admin/stats", requireAdmin, async (_req, res) => {
  try { res.json({ success: true, stats: await getSystemStats() }); }
  catch { res.status(500).json({ success: false, message: "No se pudieron cargar las estadísticas." }); }
});

app.get("/api/admin/results", requireAdmin, async (_req, res) => {
  try { res.json({ success: true, results: await getAllResults() }); }
  catch { res.status(500).json({ success: false, message: "No se pudieron cargar los resultados." }); }
});

// GET /api/admin/audit-log - últimos eventos de auditoría (solo admin)
app.get("/api/admin/audit-log", requireAdmin, async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 80;
    const entries = await listAuditLog(limit);
    res.json({ success: true, entries });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo cargar la auditoría." });
  }
});

// GET /api/admin/users - Lista de alumnos para el panel admin (solo administradores)
app.get("/api/admin/users", requireAdmin, async (_req, res) => {
  try {
    await ensureSchemaV2();
    const trialsReady = await isFreeTrialStorageReady();
    const [rows] = await getPool().execute(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, (u.role = 'admin') AS is_admin, u.career_id,
              u.access_type, u.demo_expires_at, u.demo_requested_at, TIMESTAMPDIFF(SECOND, NOW(), u.demo_expires_at) AS demo_seconds_left,
              c.name AS career_name, c.color AS career_color, u.created_at${trialsReady ? ", t.status AS free_trial_status, t.expires_at AS free_trial_expires_at" : ""}
       FROM users u JOIN careers c ON c.id = u.career_id${trialsReady ? " LEFT JOIN free_trial_accounts t ON t.user_id = u.id" : ""}
       ORDER BY u.id`
    );
    res.json({ success: true, users: rows });
  } catch (err) {
    console.error("[admin/users GET ERROR]", err);
    res.status(500).json({ success: false, message: "No se pudo cargar la lista de alumnos." });
  }
});

// POST /api/admin/users/:id/password - El admin puede cambiar la contraseña de un alumno
app.post("/api/admin/users/:id/password", requireAdmin, async (req, res) => {
  const userId = req.params.id;
  const { newPassword } = req.body || {};
  if (!userId) return res.status(400).json({ success: false, message: "Usuario no válido." });
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ success: false, message: "La nueva contraseña debe tener al menos 6 caracteres." });
  }
  if (String(newPassword).length > 64) {
    return res.status(400).json({ success: false, message: "La nueva contraseña no puede tener más de 64 caracteres." });
  }

  try {
    const { hash, salt } = hashPassword(String(newPassword));
    // Verifica existencia ANTES de actualizar (pg usa rowCount, no affectedRows)
    const [existsRows] = await getPool().execute(`SELECT id FROM users WHERE id = ? LIMIT 1`, [userId]);
    if (!(existsRows as any[]).length) {
      return res.status(404).json({ success: false, message: "El alumno no existe." });
    }
    await getPool().execute(
      `UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`,
      [hash, salt, userId]
    );

    // Seguridad: el alumno debe volver a iniciar sesión en todos sus dispositivos
    try {
      await getPool().execute(`DELETE FROM sessions WHERE user_id = ?`, [userId]);
    } catch { /* noop */ }

    audit(req, "student.reset_password", "users", userId);
    res.json({ success: true, message: "Contraseña del alumno actualizada correctamente." });
  } catch (err) {
    res.status(500).json({ success: false, message: "No se pudo actualizar la contraseña." });
  }
});

// Core Handler: Generate Interactive Evaluation from Normative / Medical Document

// API: AI Tutor Chat for Normative / Clinical Health Questions
// Fallback curated questions builder based on thematic segmentation and attached content
async function startServer() {
  registerLiveRoutes(app, { getPool, requireAuth, requireAdmin, audit });

  // Rutas API desconocidas responden JSON 404 (nunca el HTML del SPA)
  app.use("/api", (_req: express.Request, res: express.Response) => {
    res.status(404).json({ success: false, message: "No encontrado." });
  });

  if (process.env.NODE_ENV !== "production") {
    // Sirve páginas estáticas en public/*/index.html (Normas MINSA, Áreas temáticas, etc.)
    // antes de que Vite intercepte la ruta como SPA y duplique la app dentro del iframe.
    app.use(express.static(path.join(process.cwd(), "public")));
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.PORT === "3001" ? { port: 24679 } : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");

    // App instalable (PWA): el service worker y el manifest nunca se guardan en caché
    // para que los alumnos siempre reciban la última versión de la app.
    app.get(["/sw.js", "/manifest.webmanifest"], (req, res, next) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      if (req.path === "/sw.js") res.setHeader("Service-Worker-Allowed", "/");
      if (req.path === "/manifest.webmanifest") res.type("application/manifest+json");
      next();
    });

    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Manejador global de errores: respuesta JSON genérica, sin filtrar detalles internos
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(`[error] ${req.method} ${req.path}`, err?.message || err);
  if (res.headersSent) return;
  res.status(500).json({ success: false, message: "Error interno del servidor." });
});

const BIND_HOST = process.env.PORT ? "0.0.0.0" : "127.0.0.1";
  app.listen(PORT, BIND_HOST, () => {
    console.log(`CAYCES Premium Server escuchando en ${BIND_HOST}:${PORT}`);

    // El proceso debe empezar a escuchar de inmediato para superar el health check
    // del hosting. La comprobación de MySQL puede continuar en segundo plano.
    void testDatabaseConnection().then((dbOk) => {
      if (!dbOk) {
        console.warn(
          "[DB] MySQL/Hostinger NO disponible. Revisa DB_HOST, DB_PORT, DB_USER, DB_PASSWORD y DB_NAME. El login no funcionará hasta que la conexión se restablezca."
        );
      } else {
        void ensureLiveTables(getPool).catch((err: any) => {
          console.error("[live] Error asegurando tablas de clases en vivo:", err?.message || err);
        });
        console.log("[DB] Conexión a MySQL/Hostinger establecida correctamente. ✅");
      }
    });
  });
}

startServer();
