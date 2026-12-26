import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Power,
  GraduationCap,
  BookOpen,
  Check,
  X,
  ChevronLeft,
  Layers,
  FileQuestion,
  Video,
  FileSpreadsheet,
  NotebookPen,
  Scale,
  ClipboardCheck,
  Copy,
  ShieldCheck,
} from "lucide-react";
import { api } from "../lib/api";
import { BankQuestionPicker, type BankQuestion } from "./admin/BankQuestionPicker";
import { ClassExamsEditor, type EditableExam } from "./admin/ClassExamsEditor";
import { CohortsPanel } from "./admin/CohortsPanel";
import { AdminDemoPagos } from "./admin/AdminDemoPagos";
import { AdminEnVivo } from "./admin/AdminEnVivo";
import { parseGift, downloadGiftTemplate } from "../lib/giftImport";
import { CLASS_THEMATIC_AREAS, normalizeClassThematicArea } from "../lib/classCatalog";
import {
  AdminResumen,
  AdminSimulacros,
  AdminBiblioteca,
  AdminNormateca,
  AdminActividades,
  AdminCms,
  AdminLoginImages,
  AdminBackups,
  AdminFreeTrials,
} from "./admin/AdminSections";
import {
  AdminUsuariosFull,
  AdminCarreras,
  AdminTeachers,
  AdminBancoPreguntas,
  AdminReportes,
  AdminAuditLogView,
  AdminBanqueoSesiones,
} from "./admin/AdminErp";

interface AdminPanelViewProps {
  token: string | null;
  onChanged?: () => void;
}

interface GroupRow {
  id: string;
  careerId: string;
  careerName?: string;
  careerIds?: string[];
  careerNames?: string;
  name: string;
  description: string;
  status: "active" | "inactive";
  startDate: string | null;
  endDate: string | null;
  imageUrl: string | null;
  studentsCount?: number;
}

interface StudentRow {
  id: string;
  careerId?: string;
  fullName: string;
  email: string;
  phone?: string;
  status?: string;
  careerName?: string;
}

interface ClassSummary {
  id: string | number;
  classKey: string;
  title: string;
  thematicArea: string;
  status: string;
  hasExam: boolean;
  groupsCount: number;
  careerIds?: string[];
}

type Flags = {
  canVideo: boolean;
  canSlides: boolean;
  canApuntes: boolean;
  canBaseLegal: boolean;
  canExam: boolean;
};

const ALL_TRUE: Flags = { canVideo: true, canSlides: true, canApuntes: true, canBaseLegal: true, canExam: true };

const RESOURCE_META: Array<{ key: keyof Flags; label: string; icon: any }> = [
  { key: "canVideo", label: "Video", icon: Video },
  { key: "canSlides", label: "Diapositivas", icon: FileSpreadsheet },
  { key: "canApuntes", label: "Apuntes", icon: NotebookPen },
  { key: "canBaseLegal", label: "Base Legal", icon: Scale },
  { key: "canExam", label: "Examen", icon: ClipboardCheck },
];

const inputCls =
  "w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500";

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({ token, onChanged }) => {
  const [tab, setTab] = useState<string>("resumen");
  const [areas, setAreas] = useState<Array<{ id: number; name: string }>>([]);

  useEffect(() => {
    if (!token) return;
    api.adminListAreas(token).then((r) => setAreas(r.areas || [])).catch(() => {});
  }, [token]);

  const NAV = [
    { id: "resumen", label: "🏠 Dashboard" },
    { id: "usuarios", label: "👤 Usuarios" },
    { id: "carreras", label: "🎓 Carreras" },
    { id: "grupos", label: "👥 Grupos" },
    { id: "contenido", label: "📚 Clases" },
    { id: "en-vivo", label: "🎥 Clases en vivo (Zoom)" },
    { id: "docentes", label: "👨‍🏫 Docentes" },
    { id: "banco", label: "🧠 Banco de Preguntas" },
    { id: "simulacros", label: "📅 Simulacros" },
    { id: "banqueo", label: "🔥 Banqueo" },
    { id: "biblioteca", label: "🖼️ Recursos" },
    { id: "normateca", label: "📘 Normateca MINSA" },
    
    { id: "reportes", label: "📊 Reportes" },
    { id: "auditoria", label: "🛡️ Auditoría" },
    { id: "cms", label: "🪄 CMS Aula" },
    { id: "imagenes-acceso", label: "🖼️ Imágenes de acceso" },
    { id: "respaldo", label: "💾 Respaldo" },
    { id: "demo-pagos", label: "💳 Demo y pagos" },
  ];

  // ===== GRUPOS =====
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [cohorts, setCohorts] = useState<any[]>([]);
  const [classSectionFilter, setClassSectionFilter] = useState<"all" | "mis_clases" | "videoteca">("all");
  const [careers, setCareers] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GroupRow | null>(null);
  const [gForm, setGForm] = useState({ name: "", description: "", careerIds: [] as string[], status: "active" as "active" | "inactive", startDate: "", endDate: "", imageUrl: "" });
  const [studentsOf, setStudentsOf] = useState<{ group: GroupRow | null; list: StudentRow[] }>({ group: null, list: [] });
  const [allStudents, setAllStudents] = useState<StudentRow[]>([]);
  const [contentOf, setContentOf] = useState<{ group: GroupRow | null; classes: ClassSummary[]; matrix: Record<string, Flags>; loading: boolean }>({ group: null, classes: [], matrix: {}, loading: false });
  const [copyFrom, setCopyFrom] = useState<GroupRow | null>(null);
  const [copyTarget, setCopyTarget] = useState("");
  const [msg, setMsg] = useState("");

  // ===== CONTENIDO =====
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [cFormOpen, setCFormOpen] = useState(false);
  const [savingClass, setSavingClass] = useState(false);
  const [cForm, setCForm] = useState<any>(emptyClassForm());
  const [showBankPicker, setShowBankPicker] = useState(false);
  // GIFT import para examen de clase
  const [giftFile, setGiftFile] = useState<File | null>(null);
  const [giftText, setGiftText] = useState("");
  const [giftPreview, setGiftPreview] = useState<any[]>([]);
  const [giftErrors, setGiftErrors] = useState<Array<{ line: number; reason: string }>>([]);
  const [showGiftPreview, setShowGiftPreview] = useState(false);
  const [examQuestionsExpanded, setExamQuestionsExpanded] = useState(false);
  const giftInputRef = useRef<HTMLInputElement>(null);

  function emptyClassForm() {
    return {
      classKey: "",
      title: "",
      thematicArea: "",
      teacherId: "" as string | number,
      lecturer: "",
      lecturerPhoto: "",
      role: "",
      date: "",
      time: "",
      durationMinutes: 120,
      status: "recorded",
      videoUrl: "",
      slidesPdfUrl: "",
      slidesPdfName: "",
      careerIds: [] as Array<string | number>,
      groupIds: [] as Array<string | number>,
      documents: [] as Array<{ title: string; code: string; type: string; url: string }>,
      examEnabled: false,
      exam: { title: "", description: "Evalúa lo aprendido en esta clase.", timeLimitMinutes: 20, questions: [] as any[] },
      section: "mis_clases" as "mis_clases" | "videoteca",
      visibility: "transversal" as "transversal" | "careers",
      exams: [] as EditableExam[],
    };
  }

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(""), 2600);
  };

  const handleGiftFile = (file: File | null) => {
    if (!file) return;
    setGiftFile(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      setGiftText(text);
      const result = parseGift(text);
      setGiftPreview(result.questions);
      setGiftErrors(result.errors);
      setShowGiftPreview(true);
    };
    reader.readAsText(file);
  };

  const addGiftQuestions = () => {
    if (giftPreview.length === 0) return;
    const mapped = giftPreview.map((q) => ({
      prompt: q.prompt,
      type: "multiple_choice" as const,
      options: q.options,
      correctAnswer: q.correctAnswer,
      legalBasis: q.legalBasis || "",
      explanation: q.explanation || "",
      difficulty: q.difficulty || "Basico",
    }));
    setCForm((prev: any) => ({
      ...prev,
      exam: {
        ...prev.exam,
        questions: [...prev.exam.questions, ...mapped].slice(0, 20),
      },
    }));
    // Limpiar después de agregar
    setGiftFile(null);
    setGiftText("");
    setGiftPreview([]);
    setGiftErrors([]);
    setShowGiftPreview(false);
  };

  const clearGift = () => {
    setGiftFile(null);
    setGiftText("");
    setGiftPreview([]);
    setGiftErrors([]);
    setShowGiftPreview(false);
  };

  const reloadGroups = async () => {
    if (!token) return;
    try {
      const res = await api.adminListGroups(token);
      setGroups(res.groups || []);
    } catch {}
    try {
      const rc = await api.adminListCohorts(token);
      setCohorts(rc.cohorts || []);
    } catch {}
  };

  useEffect(() => {
    if (!token) return;
    reloadGroups();
    api.adminListClasses(token).then((r) => setClasses(r.classes || [])).catch(() => {});
    api.adminListAreas(token).then((r) => setAreas(r.areas || [])).catch(() => {});
    api.adminListCareers(token)
      .then((r: any) => setCareers(r.careers || []))
      .catch(() => {
        api.getCareers().then((r: any) => setCareers(r.careers || r || [])).catch(() => {});
      });
    api.adminListTeachers(token).then((r) => setTeachers(r.teachers || [])).catch(() => {});
    request("/admin/users");
    async function request(_p: string) {
      try {
        const res = await fetch("/api/admin/users", { headers: { Authorization: `Bearer ${token}` } });
        const data = await res.json();
        setAllStudents(data.users || []);
      } catch {}
    }
  }, [token]);

  const openCreate = () => {
    setEditing(null);
    setGForm({ name: "", description: "", careerIds: careers[0]?.id ? [String(careers[0].id)] : [], status: "active", startDate: "", endDate: "", imageUrl: "" });
    setFormOpen(true);
  };

  const openEdit = (g: GroupRow) => {
    setEditing(g);
    setGForm({
      name: g.name, description: g.description, careerIds: (g.careerIds?.length ? g.careerIds : [g.careerId]).map(String), status: g.status,
      startDate: g.startDate || "", endDate: g.endDate || "", imageUrl: g.imageUrl || "",
    });
    setFormOpen(true);
  };

  const saveGroup = async () => {
    if (!token) return;
    if (!gForm.name.trim() || !gForm.careerIds.length) {
      flash("Nombre y al menos una carrera son obligatorios.");
      return;
    }
    try {
      if (editing) await api.adminUpdateGroup(token, editing.id, gForm);
      else await api.adminCreateGroup(token, gForm);
      setFormOpen(false);
      await reloadGroups();
      flash(editing ? "Grupo actualizado." : "Grupo creado.");
    } catch (e: any) {
      flash(e?.message || "No se pudo guardar el grupo.");
    }
  };

  const toggleStatus = async (g: GroupRow) => {
    if (!token) return;
    await api.adminUpdateGroup(token, g.id, { status: g.status === "active" ? "inactive" : "active" }).catch(() => {});
    reloadGroups();
  };

  const removeGroup = async (g: GroupRow) => {
    if (!token || !window.confirm(`¿Eliminar el grupo "${g.name}"? Los alumnos quedarán sin grupo.`)) return;
    await api.adminDeleteGroup(token, g.id).catch(() => {});
    reloadGroups();
    flash("Grupo eliminado.");
  };

  const openStudents = async (g: GroupRow) => {
    if (!token) return;
    const res = await api.adminGroupStudents(token, g.id).catch(() => ({ students: [] }));
    setStudentsOf({ group: g, list: res.students || [] });
  };

  const assign = async (userId: string) => {
    if (!token || !studentsOf.group) return;
    const res = await api.adminAssignStudent(token, studentsOf.group.id, userId).catch((e: any) => ({ message: e?.message }));
    if (res.message) flash(res.message);
    openStudents(studentsOf.group);
    reloadGroups();
  };

  const unassign = async (userId: string) => {
    if (!token || !studentsOf.group) return;
    await api.adminUnassignStudent(token, studentsOf.group.id, userId).catch(() => {});
    flash("Alumno retirado del grupo. Conserva su historial.");
    openStudents(studentsOf.group);
    reloadGroups();
  };

  const changeGroup = async (student: StudentRow, targetGroupId: string) => {
    if (!token || !targetGroupId) return;
    const res = await api.adminSetUserGroup(token, student.id, targetGroupId).catch((e: any) => ({ message: e?.message }));
    if (res.message) flash(res.message);
    openStudents(studentsOf.group!);
    reloadGroups();
  };

  const openContent = async (g: GroupRow) => {
    if (!token) return;
    setContentOf({ group: g, classes: [], matrix: {}, loading: true });
    const [clsRes, cntRes] = await Promise.all([
      api.adminListClasses(token).catch(() => ({ classes: [] })),
      api.adminGroupContent(token, g.id).catch(() => ({ content: [] })),
    ]);
    const matrix: Record<string, Flags> = {};
    for (const row of cntRes.content || []) {
      matrix[String(row.classId)] = {
        canVideo: row.canVideo, canSlides: row.canSlides, canApuntes: row.canApuntes,
        canBaseLegal: row.canBaseLegal, canExam: row.canExam,
      };
    }
    setContentOf({ group: g, classes: clsRes.classes || [], matrix, loading: false });
  };

  const setFlag = (classId: string | number, patch: Partial<Flags>) => {
    const key = String(classId);
    setContentOf((prev) => {
      const cur = prev.matrix[key] ? { ...prev.matrix[key] } : { ...ALL_TRUE };
      Object.assign(cur, patch);
      return { ...prev, matrix: { ...prev.matrix, [key]: cur } };
    });
  };

  const toggleClass = (classId: string | number, on: boolean) => {
    const key = String(classId);
    setContentOf((prev) => {
      const matrix = { ...prev.matrix };
      if (on && !matrix[key]) matrix[key] = { ...ALL_TRUE };
      if (!on) delete matrix[key];
      return { ...prev, matrix };
    });
  };

  const areaNamesOf = useMemo(
    () => Array.from(new Set(contentOf.classes.map((c) => c.thematicArea))).sort(),
    [contentOf.classes]
  );

  const saveContent = async () => {
    if (!token || !contentOf.group) return;
    const items = Object.entries(contentOf.matrix).map(([classId, f]) => ({ classId: String(classId), ...f }));
    const res = await api.adminSaveGroupContent(token, contentOf.group.id, items).catch((e: any) => ({ message: e?.message }));
    flash(res?.message || "Contenido actualizado.");
    onChanged?.();
  };

  const massSelectAll = () => {
    const matrix: Record<string, Flags> = {};
    contentOf.classes.forEach((c) => (matrix[String(c.id)] = { ...ALL_TRUE }));
    setContentOf((prev) => ({ ...prev, matrix }));
  };
  const massSelectNone = () => setContentOf((prev) => ({ ...prev, matrix: {} }));
  const massSelectArea = (areaName: string, on: boolean) => {
    setContentOf((prev) => {
      const matrix = { ...prev.matrix };
      contentOf.classes.filter((c) => c.thematicArea === areaName).forEach((c) => {
        const key = String(c.id);
        if (on && !matrix[key]) matrix[key] = { ...ALL_TRUE };
        if (!on) delete matrix[key];
      });
      return { ...prev, matrix };
    });
  };

  // ===== CONTENIDO handlers =====
  const openClassForm = async (data?: any) => {
    setExamQuestionsExpanded(false);
    clearGift();
    if (!data) {
      setCForm({ ...emptyClassForm(), thematicArea: CLASS_THEMATIC_AREAS[0] });
    } else {
      const ck = data.classKey || data.id || "";
      let careerIds: Array<string | number> = Array.isArray(data.careerIds) ? data.careerIds.map(String) : [];
      if (ck && token && careerIds.length === 0) {
        try { const r = await api.adminGetClassCareers(token, ck); careerIds = (r.careerIds || []).map(String); } catch {}
      }
      const groupIds: Array<string | number> = Array.isArray(data.groupIds) ? data.groupIds.map(String) : [];
      // Buscar el teacher por nombre si existe
      const matchedTeacher = teachers.find(t => t.name === data.lecturer);
      setCForm({
        classKey: ck,
        title: data.title || "",
        thematicArea: normalizeClassThematicArea(data.thematicArea) || CLASS_THEMATIC_AREAS[0],
        teacherId: matchedTeacher ? matchedTeacher.id : "",
        lecturerPhoto: data.lecturerPhoto || (matchedTeacher ? matchedTeacher.avatarUrl : "") || "",
        lecturer: data.lecturer || "",
        role: data.role || "",
        date: data.date || "",
        time: data.time || "",
        durationMinutes: data.durationMinutes || 120,
        status: data.status || "recorded",
        videoUrl: data.videoUrl || "",
        slidesPdfUrl: data.slidesPdfUrl || "",
        slidesPdfName: data.slidesPdfName || "",
        careerIds,
        groupIds,
        documents: (data.documents || []).map((d: any) => ({ title: d.title || "", code: d.code || "", type: d.type || "NTS", url: d.url || "" })),
        section: data.section === "videoteca" ? "videoteca" : (data.section === "mis_clases" ? "mis_clases" : "videoteca"),
        visibility: careerIds.length > 0 ? "careers" : "transversal",
        exams: ((data.classExams && data.classExams.length ? data.classExams : (data.classExam ? [data.classExam] : [])) as any[]).map((ex: any) => ({
          id: ex.id,
          title: ex.title || "",
          description: ex.description || "Evalúa lo aprendido en esta clase.",
          timeLimitMinutes: ex.timeLimitMinutes || 20,
          careerId: ex.careerId ? String(ex.careerId) : null,
          questions: (ex.questions || []).map((q: any) => ({
            prompt: q.prompt || "", type: q.type || "multiple_choice",
            options: q.options && q.options.length ? q.options : ["", "", "", ""],
            correctAnswer: q.correctAnswer ?? "", legalBasis: q.legalBasis || "",
            explanation: q.explanation || "", difficulty: q.difficulty || "Basico",
          })),
        })),
        examEnabled: Boolean(data.classExam),
        exam: data.classExam
          ? {
              title: data.classExam.title || "",
              description: data.classExam.description || "Evalúa lo aprendido en esta clase.",
              timeLimitMinutes: data.classExam.timeLimitMinutes || 20,
              questions: (data.classExam.questions || []).map((q: any) => ({
                prompt: q.prompt || "", type: q.type || "multiple_choice",
                options: q.options && q.options.length ? q.options : ["", "", "", ""],
                correctAnswer: q.correctAnswer ?? "", legalBasis: q.legalBasis || "",
                explanation: q.explanation || "", difficulty: q.difficulty || "Basico",
              })),
            }
          : { title: "", description: "Evalúa lo aprendido en esta clase.", timeLimitMinutes: 20, questions: [] },
      });
    }
    setCFormOpen(true);
    setTab("contenido");
  };

  const groupCareerIds = useMemo(() => {
    const group = studentsOf.group;
    if (!group) return new Set<string>();
    const ids = group.careerIds?.length ? group.careerIds : (group.careerId ? [group.careerId] : []);
    return new Set(ids.map(String));
  }, [studentsOf.group]);

  const compatibleGroupStudents = useMemo(
    () => studentsOf.list.filter((student) => groupCareerIds.has(String(student.careerId))),
    [studentsOf.list, groupCareerIds]
  );

  const availableGroupStudents = useMemo(
    () => allStudents.filter((student) =>
      groupCareerIds.has(String(student.careerId)) && !studentsOf.list.some((member) => member.id === student.id)
    ),
    [allStudents, studentsOf.list, groupCareerIds]
  );

  const saveClass = async () => {
    if (!token) return;
    if (!cForm.title.trim()) { flash("El título es obligatorio."); return; }
    const normalizedArea = normalizeClassThematicArea(cForm.thematicArea);
    if (!normalizedArea) { flash("Selecciona una de las cinco áreas temáticas permitidas."); return; }
    for (const ex of (cForm.exams || []) as EditableExam[]) {
      const bad = ex.questions.findIndex((q) => !q.prompt.trim() || !q.correctAnswer || !q.options.includes(q.correctAnswer));
      if (bad >= 0) { flash(`"${ex.title || "Examen"}": la pregunta ${bad + 1} no tiene enunciado o respuesta correcta.`); return; }
    }
    const cleanCareerIds = cForm.visibility === "transversal" ? [] : (cForm.careerIds || []).map((c: any) => String(c)).filter(Boolean);
    if (cForm.visibility === "careers" && cleanCareerIds.length === 0) { flash("Marca al menos una carrera o elige Transversal."); return; }
    let effectiveGroupIds = (cForm.groupIds || []).map((g: any) => String(g)).filter(Boolean);
    if (effectiveGroupIds.length === 0 && groups.length > 0) {
      const activeGroups = groups.filter((g) => !g.status || g.status === "active");
      const matching = cleanCareerIds.length > 0
        ? activeGroups.filter((g) => {
            const gCareers = Array.isArray(g.careerIds) && g.careerIds.length ? g.careerIds.map(String) : [String(g.careerId || "")];
            return gCareers.some((cid) => cleanCareerIds.includes(cid));
          })
        : activeGroups;
      effectiveGroupIds = (matching.length > 0 ? matching : activeGroups).map((g) => String(g.id));
    }
    setSavingClass(true);
    // Resolver nombre y especialidad del docente desde el selector
    const selectedTeacher = teachers.find(t => String(t.id) === String(cForm.teacherId));
    const payload: any = {
      classKey: cForm.classKey || undefined,
      title: cForm.title, thematicArea: normalizedArea,
      lecturer: selectedTeacher ? selectedTeacher.name : cForm.lecturer,
      role: selectedTeacher ? selectedTeacher.specialty : cForm.role,
      date: cForm.date, time: cForm.time,
      durationMinutes: Number(cForm.durationMinutes) || 120, status: cForm.status,
      videoUrl: cForm.videoUrl, slidesPdfUrl: cForm.slidesPdfUrl, slidesPdfName: cForm.slidesPdfName,
      lecturerPhoto: cForm.lecturerPhoto || undefined,
      documents: cForm.documents.filter((d: any) => d.title.trim()),
      exams: (cForm.exams || []).filter((e: EditableExam) => e.questions.length > 0),
      section: cForm.section,
      groupIds: effectiveGroupIds,
      careerIds: cleanCareerIds,
    };
    try {
      const res = cForm.classKey
        ? await api.adminUpdateClass(token, cForm.classKey, payload)
        : await api.adminSaveClass(token, payload);
      if (!res.success) throw new Error(res.message);
      const savedKey = cForm.classKey || res.classKey || "";
      // Guardar carreras visibles (respaldo adicional al guardado directo en payload)
      if (savedKey) {
        try { await api.adminSetClassCareers(token, savedKey, cleanCareerIds); } catch {}
      }
      flash("Clase guardada ✓");
      setCFormOpen(false);
      const r = await api.adminListClasses(token);
      setClasses(r.classes || []);
      onChanged?.();
    } catch (e: any) {
      flash(e?.message || "No se pudo guardar la clase.");
    } finally {
      setSavingClass(false);
    }
  };

  const deleteClass = async (ck: string) => {
    if (!token || !window.confirm("¿Eliminar esta clase? Se quitará de todos los grupos.")) return;
    await api.adminDeleteClass(token, ck).catch(() => {});
    const r = await api.adminListClasses(token);
    setClasses(r.classes || []);
    flash("Clase eliminada.");
    onChanged?.();
  };

  if (!token) return null;

  return (
    <div className="max-w-7xl mx-auto pb-12 space-y-5">
      {/* ===== HEADER PROFESIONAL ===== */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 p-6 md:p-8 text-white border border-slate-700 shadow-xl">
        <div className="absolute top-0 right-0 -mt-20 -mr-20 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 -mb-12 -ml-12 w-64 h-64 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 text-xs font-semibold mb-3">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-slate-950 ring-1 ring-cyan-200/30 overflow-hidden"><img src="/brand/emblema-blanco.png" alt="CAYCES" className="h-3.5 w-3.5 object-contain" /></span>
            Panel de Administración · CAYCES HUB
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight">CAYCES HUB</h1>
          <p className="text-slate-300 text-sm mt-1">Gestiona carreras, grupos, alumnos y contenido académico.</p>
        </div>
      </div>

      {/* ===== NAVEGACIÓN ===== */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-2xl p-1.5 shadow-md overflow-x-auto">
        <div className="flex items-center gap-0.5 min-w-max px-1">
          {NAV.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`px-4 py-2.5 text-[13px] font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                tab === n.id
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-600/25"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {n.label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold px-4 py-3">{msg}</div>
      )}

      {tab === "resumen" && <AdminResumen token={token!} go={(t) => setTab(t)} />}
      {tab === "usuarios" && <AdminUsuariosFull token={token!} />}
      {tab === "carreras" && <AdminCarreras token={token!} />}
      {tab === "docentes" && <AdminTeachers token={token!} onChanged={() => api.adminListTeachers(token!).then(r => setTeachers(r.teachers || [])).catch(() => {})} />}
      {tab === "banco" && <AdminBancoPreguntas token={token!} />}
      {tab === "banqueo" && <AdminBanqueoSesiones token={token!} />}
      {tab === "en-vivo" && <AdminEnVivo token={token!} />}
      {tab === "reportes" && <AdminReportes token={token!} />}
      {tab === "auditoria" && <AdminAuditLogView token={token!} />}
      {tab === "simulacros" && <AdminSimulacros token={token!} areas={areas} />}
      {tab === "biblioteca" && <AdminBiblioteca token={token!} />}
      {tab === "normateca" && <AdminNormateca token={token!} />}
      
      {tab === "cms" && <AdminCms token={token!} />}
      {tab === "imagenes-acceso" && <AdminLoginImages token={token!} />}
      {tab === "respaldo" && <AdminBackups token={token!} />}
      {(tab === "demo-pagos" || tab === "pruebas-gratis") && <AdminDemoPagos token={token!} />}

      {/* ============ TAB GRUPOS ============ */}
      {tab === "grupos" && (
        <div className="space-y-4">
          {!contentOf.group && (
            <CohortsPanel token={token!} cohorts={cohorts} groups={groups as any} onChanged={reloadGroups} flash={flash} />
          )}
          {contentOf.group ? (
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-slate-50/80 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <button onClick={() => setContentOf({ group: null, classes: [], matrix: {}, loading: false })} className="p-2 rounded-xl border border-slate-200 hover:bg-white text-slate-700"><ChevronLeft className="w-4 h-4" /></button>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">Contenido de {contentOf.group.name}</h2>
                    <p className="text-xs text-slate-500">{contentOf.group.careerNames || contentOf.group.careerName} · marca la clase y ajusta recursos</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={massSelectAll} className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100">Seleccionar todas</button>
                  <button onClick={massSelectNone} className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200">Deseleccionar todas</button>
                  <button onClick={saveContent} disabled={contentOf.loading} className="px-4 py-2 rounded-lg text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50">Guardar accesos</button>
                </div>
              </div>

              <div className="p-5 space-y-6 max-h-[62vh] overflow-y-auto">
                {contentOf.loading && <p className="text-sm text-slate-400">Cargando…</p>}
                {!contentOf.loading && contentOf.classes.length === 0 && (
                  <div className="text-center py-10 space-y-1">
                    <BookOpen className="w-9 h-9 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">Aún no tienes contenido disponible.</p>
                    <p className="text-xs text-slate-400">Crea clases en la pestaña 📚 Contenido para asignarlas aquí.</p>
                  </div>
                )}
                {areaNamesOf.map((areaName) => {
                  const areaClasses = contentOf.classes.filter((c) => c.thematicArea === areaName);
                  const allOn = areaClasses.every((c) => contentOf.matrix[String(c.id)]);
                  return (
                    <div key={areaName} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">{areaName}</p>
                        <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 cursor-pointer">
                          <input type="checkbox" checked={allOn} onChange={(e) => massSelectArea(areaName, e.target.checked)} className="accent-emerald-600 w-3.5 h-3.5" />
                          Todas las clases
                        </label>
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                        {areaClasses.map((c) => {
                          const flags = contentOf.matrix[String(c.id)];
                          return (
                            <div key={c.id} className={`rounded-xl border p-3 transition-colors ${flags ? "border-emerald-300 bg-emerald-50/60" : "border-slate-200 bg-white"}`}>
                              <label className="flex items-start gap-2 cursor-pointer">
                                <input type="checkbox" checked={Boolean(flags)} onChange={(e) => toggleClass(c.id, e.target.checked)} className="accent-emerald-600 w-4 h-4 mt-0.5" />
                                <span className="text-sm font-bold text-slate-800 leading-snug flex-1">{c.title}</span>
                              </label>
                              {flags && (
                                <div className="mt-2 pl-6 flex flex-wrap gap-x-3 gap-y-1.5">
                                  {RESOURCE_META.map(({ key, label, icon: Icon }) => (
                                    <label key={key} className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 cursor-pointer">
                                      <input type="checkbox" checked={flags[key]} onChange={(e) => setFlag(c.id, { [key]: e.target.checked })} className="accent-emerald-600 w-3 h-3" />
                                      <Icon className="w-3 h-3" /> {label}
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : studentsOf.group ? (
            <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-5 py-4 bg-slate-50/80 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <button onClick={() => setStudentsOf({ group: null, list: [] })} className="p-2 rounded-xl border border-slate-200 hover:bg-white text-slate-700"><ChevronLeft className="w-4 h-4" /></button>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">Alumnos · {studentsOf.group.name}</h2>
                    <p className="text-xs text-slate-500">{compatibleGroupStudents.length} alumno(s) de las carreras habilitadas · heredan los permisos del grupo</p>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-0 divide-x divide-slate-100">
                <div className="p-5 space-y-2">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700 mb-1">Dentro del grupo</p>
                  {compatibleGroupStudents.length === 0 && <p className="text-xs text-slate-400 py-4 text-center">Sin alumnos de las carreras de este grupo todavía.</p>}
                  {compatibleGroupStudents.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate">{s.fullName}</p>
                        <p className="text-[11px] text-slate-400 truncate">{s.email}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select value="" onChange={(e) => changeGroup(s, e.target.value)} className="text-[11px] font-semibold border border-slate-200 rounded-lg px-1.5 py-1 text-slate-600 bg-white">
                          <option value="">Cambiar a…</option>
                          {(groups.filter(g => g.id !== studentsOf.group!.id && (g.careerIds || [g.careerId]).includes(String(s.careerId || "")))).map(g => (
                            <option key={g.id} value={g.id}>{g.name}</option>
                          ))}
                        </select>
                        <button onClick={() => unassign(s.id)} title="Retirar" className="p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="p-5 space-y-2 bg-slate-50/40">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">Agregar alumno</p>
                  {availableGroupStudents.length === 0 && <p className="text-xs text-slate-400 py-4 text-center">No hay alumnos disponibles de las carreras seleccionadas.</p>}
                  {availableGroupStudents.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-white">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate">{s.fullName}{s.careerName ? ` · ${s.careerName}` : ""}</p>
                        <p className="text-[11px] text-slate-400 truncate">{s.email}</p>
                      </div>
                      <button onClick={() => assign(s.id)} className="shrink-0 p-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100" title="Asignar"><Plus className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-500">{groups.length} grupo(s) registrados</p>
                <button onClick={openCreate} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500"><Plus className="w-4 h-4" /> Crear grupo</button>
              </div>

              {groups.length === 0 && (
                <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-2">
                  <Users className="w-10 h-10 text-slate-300 mx-auto" />
                  <h3 className="text-base font-extrabold text-slate-800">Sin grupos todavía</h3>
                  <p className="text-sm text-slate-500">Crea el primer grupo de una carrera para empezar a asignar alumnos y contenido.</p>
                </div>
              )}

              {formOpen && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl p-6 space-y-3.5">
                    <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-slate-900">{editing ? "Editar grupo" : "Crear grupo"}</h3><button type="button" onClick={() => setFormOpen(false)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
                    <input className={inputCls} placeholder="Nombre del grupo (ej. Grupo A — Marzo)" value={gForm.name} onChange={(e) => setGForm({ ...gForm, name: e.target.value })} />
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Carreras del grupo *</p>
                      <p className="text-[10px] text-slate-400">Marca una o varias carreras. Los alumnos de cualquiera de ellas podrán pertenecer a este grupo.</p>
                      <div className="flex flex-wrap gap-2">
                        {careers.map((c: any) => {
                          const id = String(c.id);
                          const checked = gForm.careerIds.includes(id);
                          return <label key={id} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border cursor-pointer text-xs font-bold transition-colors ${checked ? "bg-emerald-50 border-emerald-300 text-emerald-800" : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"}`}>
                            <input type="checkbox" checked={checked} onChange={() => setGForm({ ...gForm, careerIds: checked ? gForm.careerIds.filter(x => x !== id) : [...gForm.careerIds, id] })} className="accent-emerald-600" />
                            {c.name}
                          </label>;
                        })}
                      </div>
                    </div>
                    <textarea className={`${inputCls} h-20 resize-none`} placeholder="Descripción" value={gForm.description} onChange={(e) => setGForm({ ...gForm, description: e.target.value })} />
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="text-[11px] font-bold text-slate-500">Inicio<input type="date" className={inputCls} value={gForm.startDate} onChange={(e) => setGForm({ ...gForm, startDate: e.target.value })} /></label>
                      <label className="text-[11px] font-bold text-slate-500">Fin (opcional)<input type="date" className={inputCls} value={gForm.endDate} onChange={(e) => setGForm({ ...gForm, endDate: e.target.value })} /></label>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <select className={inputCls} value={gForm.status} onChange={(e) => setGForm({ ...gForm, status: e.target.value as "active" | "inactive" })}>
                        <option value="active">Activo</option>
                        <option value="inactive">Inactivo</option>
                      </select>
                      <input className={inputCls} placeholder="URL de imagen (opcional)" value={gForm.imageUrl} onChange={(e) => setGForm({ ...gForm, imageUrl: e.target.value })} />
                    </div>
                    <div className="flex gap-2.5 pt-1">
                      <button onClick={() => setFormOpen(false)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
                      <button onClick={saveGroup} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold">{editing ? "Guardar cambios" : "Crear grupo"}</button>
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {groups.map((g) => (
                  <div key={g.id} className={`rounded-2xl bg-white border shadow-xs p-5 space-y-3 ${g.status === "active" ? "border-slate-200" : "border-slate-200 opacity-70"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">{g.careerNames || g.careerName}</p>
                        <h3 className="text-sm font-extrabold text-slate-900 leading-snug">{g.name}</h3>
                      </div>
                      <span className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${g.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                        {g.status === "active" ? "Activo" : "Inactivo"}
                      </span>
                    </div>
                    {g.description && <p className="text-xs text-slate-500 line-clamp-2">{g.description}</p>}
                    <div className="flex items-center gap-3 text-[11px] text-slate-500 font-semibold">
                      <span className="inline-flex items-center gap-1"><GraduationCap className="w-3.5 h-3.5" /> {g.studentsCount ?? 0} alumnos</span>
                      {g.startDate && <span>{g.startDate}{g.endDate ? ` → ${g.endDate}` : ""}</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button onClick={() => openStudents(g)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"><Users className="w-3 h-3" /> Alumnos</button>
                      <button onClick={() => openContent(g)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"><Layers className="w-3 h-3" /> Contenido</button>
                      <button onClick={() => { setCopyFrom(g); setCopyTarget(""); }} className="p-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100" title="Copiar contenido a otro grupo"><Copy className="w-3 h-3" /></button>
                      <button onClick={() => openEdit(g)} className="p-1.5 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200" title="Editar"><Pencil className="w-3 h-3" /></button>
                      <button onClick={() => toggleStatus(g)} className="p-1.5 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100" title={g.status === "active" ? "Desactivar" : "Activar"}><Power className="w-3 h-3" /></button>
                      <button onClick={() => removeGroup(g)} className="p-1.5 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100" title="Eliminar"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ============ MODAL COPIAR CONFIGURACIÓN ============ */}
      {copyFrom && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-slate-900">Copiar contenido del grupo</h3><button type="button" onClick={() => setCopyFrom(null)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>
            <p className="text-xs text-slate-500">Se copiarán las <b>{groups.find(g => g.id === copyFrom.id)?.studentsCount ? "" : ""}clases y permisos</b> de <b>{copyFrom.name}</b> al grupo destino (reemplazando su contenido actual).</p>
            <select value={copyTarget} onChange={e => setCopyTarget(e.target.value)} className={inputCls}>
              <option value="">Grupo destino…</option>
              {groups.filter(g => g.id !== copyFrom.id && (g.careerIds || [g.careerId]).some(id => (copyFrom.careerIds || [copyFrom.careerId]).includes(id))).map(g => (<option key={g.id} value={g.id}>{g.careerNames || g.careerName} · {g.name}</option>))}
            </select>
            <div className="flex gap-2.5 pt-1">
              <button onClick={() => setCopyFrom(null)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
              <button onClick={async () => {
                if (!copyTarget) return;
                const r = await api.adminCopyGroupContent(token!, copyFrom.id, copyTarget);
                flash(r.message || "Configuración copiada.");
                setCopyFrom(null); reloadGroups();
              }} disabled={!copyTarget} className="flex-1 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-extrabold disabled:opacity-40">Copiar ahora</button>
            </div>
          </div>
        </div>
      )}

      {/* ============ TAB CONTENIDO ============ */}
      {tab === "contenido" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-slate-500">{classes.length} clase(s)</p>
              {([["all", "Todas"], ["mis_clases", "🎓 Mis clases"], ["videoteca", "🎬 Videoteca"]] as const).map(([val, label]) => (
                <button key={val} type="button" onClick={() => setClassSectionFilter(val)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold border ${classSectionFilter === val ? "bg-[#174063] text-white border-[#174063]" : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"}`}>
                  {label} ({val === "all" ? classes.length : classes.filter((c: any) => (c.section || "videoteca") === val).length})
                </button>
              ))}
            </div>
            <button onClick={() => openClassForm()} className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500"><Plus className="w-4 h-4" /> Nueva clase</button>
          </div>

          {classes.length === 0 && (
            <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-2">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-extrabold text-slate-800">Aún no hay clases creadas</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">Crea una clase con su video, PDF, apuntes, base legal y examen; luego asígnala a los grupos.</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {classes.filter((c: any) => classSectionFilter === "all" || (c.section || "videoteca") === classSectionFilter).map((c: any) => {
              const selectedCareerNames = (c.careerIds || [])
                .map((cid) => careers.find((cr: any) => String(cr.id) === String(cid))?.name)
                .filter(Boolean);
              return (
                <div key={c.classKey} className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-2.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">{c.thematicArea || "Sin área"}</p>
                  <h3 className="text-sm font-extrabold text-slate-900 leading-snug">{c.title}</h3>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{c.status}</span>
                    <span className={`px-2 py-0.5 rounded-full ${c.section === "mis_clases" ? "bg-cyan-50 text-cyan-800 border border-cyan-200" : "bg-slate-50 text-slate-600 border border-slate-200"}`}>{c.section === "mis_clases" ? "🎓 Mis clases" : "🎬 Videoteca"}</span>
                    {c.hasExam && <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700">{c.examsCount > 1 ? `${c.examsCount} exámenes` : "Con examen"}</span>}
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {selectedCareerNames.length > 0
                        ? `🎯 Solo: ${selectedCareerNames.join(", ")}`
                        : "🌐 Transversal"}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{c.groupsCount} grupo(s)</span>
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <button onClick={() => api.adminGetClass(token!, c.classKey).then((r) => openClassForm(r.class)).catch(() => flash("No se pudo cargar la clase."))} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"><Pencil className="w-3 h-3" /> Editar</button>
                    <button onClick={() => deleteClass(c.classKey)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100"><Trash2 className="w-3 h-3" /> Eliminar</button>
                  </div>
                </div>
              );
            })}
          </div>

          {cFormOpen && (
            <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto">
              <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl my-8 p-6 space-y-4">
                <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-slate-900">{cForm.classKey ? "Editar clase" : "Nueva clase"}</h3><button type="button" onClick={() => setCFormOpen(false)} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button></div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <input className={`${inputCls} sm:col-span-2`} placeholder="Título de la clase *" value={cForm.title} onChange={(e) => setCForm({ ...cForm, title: e.target.value })} />
                  <select className={inputCls} value={cForm.thematicArea} onChange={(e) => setCForm({ ...cForm, thematicArea: e.target.value })}>
                    <option value="">Área…</option>
                    {CLASS_THEMATIC_AREAS.map((area) => (<option key={area} value={area}>{area}</option>))}
                  </select>
                  <select className={inputCls} value={cForm.status} onChange={(e) => setCForm({ ...cForm, status: e.target.value })}>
                    <option value="recorded">Grabada</option>
                    <option value="live">En vivo</option>
                    <option value="upcoming">Próxima</option>
                  </select>
                  {/* Selector de docente */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Docente</p>
                    {teachers.length > 0 ? (
                      <div className="flex gap-2 items-center">
                        <select
                          className={`${inputCls} flex-1`}
                          value={String(cForm.teacherId)}
                          onChange={e => {
                            const t = teachers.find(t => String(t.id) === e.target.value);
                            setCForm({ ...cForm, teacherId: e.target.value, lecturer: t?.name || "", role: t?.specialty || "", lecturerPhoto: t?.avatarUrl || "" });
                          }}
                        >
                          <option value="">— Sin docente —</option>
                          {teachers.map(t => (
                            <option key={t.id} value={String(t.id)}>
                              {t.name}{t.specialty ? ` · ${t.specialty}` : ""}
                            </option>
                          ))}
                        </select>
                        {cForm.teacherId && (() => {
                          const t = teachers.find(t => String(t.id) === String(cForm.teacherId));
                          return t?.avatarUrl ? (
                            <img src={t.avatarUrl} alt={t.name} className="w-9 h-9 rounded-full object-cover border-2 border-emerald-200 shrink-0" />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 text-xs font-bold shrink-0">
                              {t?.name?.[0] || "?"}
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        ⚠️ No hay docentes creados. Ve al tab <b>👨‍🏫 Docentes</b> y crea los docentes primero.
                      </p>
                    )}
                  </div>

                  {/* URL de foto del docente (override manual) */}
                  <div className="sm:col-span-2 space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">Foto del docente (URL)</p>
                    <div className="flex gap-2 items-center">
                      <input
                        className={`${inputCls} flex-1`}
                        placeholder="https://... (se autocompletará si seleccionas un docente)"
                        value={cForm.lecturerPhoto}
                        onChange={e => setCForm({ ...cForm, lecturerPhoto: e.target.value })}
                      />
                      {cForm.lecturerPhoto && (
                        <img src={cForm.lecturerPhoto} alt="preview" className="w-9 h-9 rounded-full object-cover border-2 border-slate-200 shrink-0" onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
                      )}
                    </div>
                  </div>

                  {/* SECCIÓN: Mis clases (docentes) o Videoteca (videos IA) */}
                  <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                    {([
                      ["mis_clases", "🎓 Mis clases", "Clase de un docente (la demo no la ve)"],
                      ["videoteca", "🎬 Videoteca", "Video educativo de apoyo"],
                    ] as const).map(([val, label, hint]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCForm({ ...cForm, section: val })}
                        className={`rounded-xl border p-3 text-left transition ${cForm.section === val ? "border-[#0a8fa8] bg-cyan-50 ring-2 ring-cyan-100" : "border-slate-200 bg-white hover:border-cyan-300"}`}
                      >
                        <p className="text-xs font-extrabold text-[#174063]">{label}</p>
                        <p className="text-[11px] text-slate-500">{hint}</p>
                      </button>
                    ))}
                  </div>

                  {/* VISIBILIDAD: transversal (todas) o carreras específicas */}
                  <div className="sm:col-span-2 space-y-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-800">🎓 ¿Quién puede ver esta clase?</p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      <label className={`flex items-start gap-2 rounded-lg border p-2.5 ${cForm.visibility === "transversal" ? "border-emerald-400 bg-white" : "border-slate-200 bg-white/60"}`}>
                        <input type="radio" name="class-visibility" className="mt-0.5 accent-emerald-600" checked={cForm.visibility === "transversal"} onChange={() => setCForm({ ...cForm, visibility: "transversal" })} />
                        <span><span className="block text-xs font-extrabold text-slate-800">🌐 Transversal</span><span className="text-[11px] text-slate-500">Todas las carreras</span></span>
                      </label>
                      <label className={`flex items-start gap-2 rounded-lg border p-2.5 ${cForm.visibility === "careers" ? "border-blue-400 bg-white" : "border-slate-200 bg-white/60"}`}>
                        <input type="radio" name="class-visibility" className="mt-0.5 accent-blue-600" checked={cForm.visibility === "careers"} onChange={() => setCForm({ ...cForm, visibility: "careers" })} />
                        <span><span className="block text-xs font-extrabold text-slate-800">🎯 Carreras específicas</span><span className="text-[11px] text-slate-500">Solo las profesiones que marques</span></span>
                      </label>
                    </div>
                    {cForm.visibility === "careers" && (
                      careers.length > 0 ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {careers.map((c: any) => {
                            const id = String(c.id);
                            const checked = cForm.careerIds.map(String).includes(id);
                            return (
                              <label key={id} className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition-colors ${checked ? "bg-blue-600 border-blue-600 text-white shadow-xs" : "bg-white border-slate-200 text-slate-700 hover:border-blue-400"}`}>
                                <input
                                  type="checkbox"
                                  className="accent-blue-600"
                                  checked={checked}
                                  onChange={() => setCForm({ ...cForm, careerIds: checked ? cForm.careerIds.filter((x: any) => String(x) !== id) : [...cForm.careerIds, id] })}
                                />
                                {c.name}
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">Sin carreras creadas todavía.</p>
                      )
                    )}
                    <p className="text-[11px] font-bold text-blue-800">
                      {cForm.visibility === "transversal"
                        ? "✓ La verán los alumnos de todas las carreras."
                        : cForm.careerIds.length
                          ? `✓ Solo la verán: ${cForm.careerIds.map((cid: any) => careers.find((cr: any) => String(cr.id) === String(cid))?.name || cid).join(", ")} (aunque compartan grupo o cohorte con otras carreras).`
                          : "Marca una o más carreras."}
                    </p>
                  </div>

                  {/* Selector de GRUPOS / COHORTES (opcional) */}
                  <details className="sm:col-span-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-1.5" open={cForm.groupIds.length > 0}>
                    <summary className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                      👥 Cohortes y grupos (opcional)
                      <span className="ml-1 font-normal normal-case text-slate-500">— si no eliges, se publica en todos los grupos activos que correspondan</span>
                    </summary>
                    {cohorts.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-bold text-slate-500">Cohortes:</span>
                        {cohorts.filter((co: any) => co.status !== "inactive").map((co: any) => {
                          const ids = (co.groupIds || []).map(String);
                          const all = ids.length > 0 && ids.every((g: string) => cForm.groupIds.map(String).includes(g));
                          return (
                            <button
                              key={co.id}
                              type="button"
                              onClick={() => {
                                const current = new Set<string>(cForm.groupIds.map(String));
                                ids.forEach((g: string) => (all ? current.delete(g) : current.add(g)));
                                setCForm({ ...cForm, groupIds: [...current] });
                              }}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-extrabold ${all ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white border-emerald-200 text-emerald-800 hover:border-emerald-400"}`}
                              title={`${ids.length} grupo(s)`}
                            >
                              {all ? "✓ " : "+ "}{co.name} ({ids.length})
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {groups.length > 0 ? (
                      <>
                        <div className="flex flex-wrap gap-2">
                          {groups.map((g) => {
                            const checked = cForm.groupIds.map(String).includes(String(g.id));
                            const careerLabel = g.careerNames || g.careerName || "";
                            return (
                              <label key={g.id} className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border cursor-pointer text-xs font-bold transition-colors ${checked ? "bg-emerald-100 border-emerald-400 text-emerald-900" : "bg-white border-slate-200 text-slate-700 hover:border-emerald-400"}`}>
                                <input
                                  type="checkbox"
                                  className="accent-emerald-600"
                                  checked={checked}
                                  onChange={() => {
                                    const id = String(g.id);
                                    setCForm({
                                      ...cForm,
                                      groupIds: checked
                                        ? cForm.groupIds.filter((x: any) => String(x) !== id)
                                        : [...cForm.groupIds, id],
                                    });
                                  }}
                                />
                                <span>
                                  <strong>{g.name}</strong>
                                  {careerLabel ? <span className="text-[11px] font-normal text-slate-500"> · ({careerLabel})</span> : null}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        <p className="text-[11px] font-semibold text-emerald-700">
                          {(!Array.isArray(cForm.groupIds) || cForm.groupIds.length === 0)
                            ? "✓ Al dejar vacío se habilitará automáticamente en los grupos activos compatibles."
                            : cForm.careerIds.length > 0
                              ? `✓ Dentro del grupo seleccionado, SOLO los alumnos de la(s) carrera(s) marcada(s) arriba podrán ver esta clase.`
                              : `✓ Todos los alumnos del grupo seleccionado podrán ver esta clase.`}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-amber-600">Crea primero un grupo en el tab 👥 Grupos para poder asignar esta clase.</p>
                    )}
                  </details>
                </div>

                <details className="group rounded-xl border border-slate-200">
                  <summary className="cursor-pointer select-none px-3.5 py-2.5 text-xs font-bold text-slate-600 flex items-center gap-2"><Video className="w-3.5 h-3.5 text-emerald-600" /> Recursos: video, PDF y base legal</summary>
                  <div className="px-3.5 pb-3.5 pt-1 space-y-3">
                    <input className={inputCls} placeholder="URL del video (YouTube / Drive / Vimeo / mp4)" value={cForm.videoUrl} onChange={(e) => setCForm({ ...cForm, videoUrl: e.target.value })} />
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                      <b>Protección del video:</b> la plataforma no mostrará enlaces externos y el reproductor de YouTube se abrirá en modo restringido. YouTube no permite ocultar completamente el ID del video; para contenido que no debe compartirse usa un proveedor privado con restricción por dominio o enlaces firmados.
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <input className={inputCls} placeholder="URL del PDF de diapositivas" value={cForm.slidesPdfUrl} onChange={(e) => setCForm({ ...cForm, slidesPdfUrl: e.target.value })} />
                      <input className={inputCls} placeholder="Nombre visible del PDF" value={cForm.slidesPdfName} onChange={(e) => setCForm({ ...cForm, slidesPdfName: e.target.value })} />
                    </div>
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Base legal / documentos</p>
                      {cForm.documents.map((d: any, i: number) => (
                        <div key={i} className="grid grid-cols-[1fr_80px_90px_1fr_32px] gap-2">
                          <input className={inputCls} placeholder="Título" value={d.title} onChange={(e) => { const docs = [...cForm.documents]; docs[i] = { ...docs[i], title: e.target.value }; setCForm({ ...cForm, documents: docs }); }} />
                          <input className={inputCls} placeholder="Código" value={d.code} onChange={(e) => { const docs = [...cForm.documents]; docs[i] = { ...docs[i], code: e.target.value }; setCForm({ ...cForm, documents: docs }); }} />
                          <input className={inputCls} placeholder="Tipo" value={d.type} onChange={(e) => { const docs = [...cForm.documents]; docs[i] = { ...docs[i], type: e.target.value }; setCForm({ ...cForm, documents: docs }); }} />
                          <input className={inputCls} placeholder="URL" value={d.url} onChange={(e) => { const docs = [...cForm.documents]; docs[i] = { ...docs[i], url: e.target.value }; setCForm({ ...cForm, documents: docs }); }} />
                          <button onClick={() => setCForm({ ...cForm, documents: cForm.documents.filter((_: any, j: number) => j !== i) })} className="rounded-lg bg-rose-50 text-rose-600 border border-rose-200"><X className="w-4 h-4 m-auto" /></button>
                        </div>
                      ))}
                      <button onClick={() => setCForm({ ...cForm, documents: [...cForm.documents, { title: "", code: "", type: "NTS", url: "" }] })} className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800">+ Agregar documento</button>
                    </div>
                  </div>
                </details>

                <ClassExamsEditor
                  exams={cForm.exams || []}
                  onChange={(exams) => setCForm((prev: any) => ({ ...prev, exams }))}
                  careers={careers}
                  classTitle={cForm.title}
                />

                <div className="flex gap-2.5 pt-1">
                  <button onClick={() => setCFormOpen(false)} className="flex-1 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50">Cancelar</button>
                  <button onClick={saveClass} disabled={savingClass} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold disabled:opacity-50">{savingClass ? "Guardando…" : "Guardar clase"}</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

{showBankPicker && token && (
        <BankQuestionPicker
          token={token}
          maxSelectable={Math.max(0, 20 - cForm.exam.questions.length)}
          onClose={() => setShowBankPicker(false)}
          onConfirm={(picked: BankQuestion[]) => {
            const mapped = picked.map((q) => ({
              prompt: q.prompt, type: "multiple_choice", options: q.options,
              correctAnswer: q.correctAnswer, legalBasis: q.legalBasis || "",
              explanation: q.explanation || "", difficulty: q.difficulty || "Basico",
            }));
            setCForm((prev: any) => ({ ...prev, exam: { ...prev.exam, questions: [...prev.exam.questions, ...mapped].slice(0, 20) } }));
          }}
        />
      )}
    </div>
  );

  function updQ(qi: number, patch: any) {
    setCForm((prev: any) => {
      const questions = prev.exam.questions.map((q: any, i: number) => (i === qi ? { ...q, ...patch } : q));
      return { ...prev, exam: { ...prev.exam, questions } };
    });
  }
};

const ShieldBadge = () => <ShieldIconSmall />;
const ShieldIconSmall = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>
);
