import React, { useState } from "react";
import {
  UserCircle,
  Mail,
  Phone,
  GraduationCap,
  Award,
  Timer,
  Flame,
  Target,
  TrendingUp,
  BarChart3,
  BookMarked,
  CalendarDays,
  Sparkles,
  Activity,
  Layers,
  HeartPulse,
  ShieldCheck,
  Microscope,
  Brain,
  CheckCircle2,
  Lock,
  LogOut,
  KeyRound,
  Eye,
  EyeOff,
  Shield,
  X,
} from "lucide-react";
import { PerformanceMetrics, AreaCard, StudentProgressData } from "../types";
import { AuthUser, api } from "../lib/api";

interface ProfileViewProps {
  user: AuthUser;
  metrics: PerformanceMetrics;
  areaCards: AreaCard[];
  token: string;
  onLogout?: () => void;
  studentProgress?: StudentProgressData | null;
  groupName?: string;
  onNavigateTab?: (tab: string) => void;
}

const AREA_ICONS: Record<string, any> = {
  "Salud Pública": Activity,
  "Gestión de Servicios de Salud": Layers,
  "Cuidado Integral de la Salud": HeartPulse,
  "Ética e Interculturalidad": ShieldCheck,
  "Investigación": Microscope,
  "Farmacoterapéutica y PRM": Brain,
  "Procedimientos Clínicos y Guías": BookMarked,
};

const colorMap: Record<string, { bar: string; chip: string; soft: string }> = {
  emerald: { bar: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 border-emerald-200", soft: "bg-emerald-100 text-emerald-700" },
  blue: { bar: "bg-blue-500", chip: "bg-blue-50 text-blue-700 border-blue-200", soft: "bg-blue-100 text-blue-700" },
  cyan: { bar: "bg-cyan-500", chip: "bg-cyan-50 text-cyan-700 border-cyan-200", soft: "bg-cyan-100 text-cyan-700" },
  amber: { bar: "bg-amber-500", chip: "bg-amber-50 text-amber-700 border-amber-200", soft: "bg-amber-100 text-amber-700" },
  indigo: { bar: "bg-indigo-500", chip: "bg-indigo-50 text-indigo-700 border-indigo-200", soft: "bg-indigo-100 text-indigo-700" },
  purple: { bar: "bg-purple-500", chip: "bg-purple-50 text-purple-700 border-purple-200", soft: "bg-purple-100 text-purple-700" },
  rose: { bar: "bg-rose-500", chip: "bg-rose-50 text-rose-700 border-rose-200", soft: "bg-rose-100 text-rose-700" },
};

const areaCardMap: Record<string, AreaCard> = {};
export const ProfileView: React.FC<ProfileViewProps> = ({ user, metrics, areaCards, token, onLogout, studentProgress, groupName, onNavigateTab }) => {
  areaCards.forEach((ac) => {
    areaCardMap[ac.thematicArea || ac.name] = ac;
  });

  // Cambio de contraseña
  const [changeModalOpen, setChangeModalOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [changeSuccess, setChangeSuccess] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangeError(null);
    setChangeSuccess(null);
    if (!currentPw || !newPw || !confirmPw) {
      setChangeError("Completa todos los campos.");
      return;
    }
    if (newPw.length < 6) {
      setChangeError("La nueva contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (newPw !== confirmPw) {
      setChangeError("La nueva contraseña y su confirmación no coinciden.");
      return;
    }
    setChanging(true);
    try {
      const res = await api.changePassword(token, currentPw, newPw);
      setChangeSuccess(res.message || "¡Contraseña actualizada!");
      setCurrentPw("");
      setNewPw("");
      setConfirmPw("");
    } catch (err: any) {
      setChangeError(err.message || "No se pudo cambiar la contraseña.");
    } finally {
      setChanging(false);
    }
  };

  const resetChangeModal = () => {
    setChangeModalOpen(false);
    setCurrentPw("");
    setNewPw("");
    setConfirmPw("");
    setChangeError(null);
    setChangeSuccess(null);
    setShowPw(false);
  };

  const initials = user.fullName
    .split(" ")
    .map((n) => n.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const masteryPct = Math.round((metrics.transversalMastery + metrics.specificMastery) / 2);

  const transversalAreas = metrics.areaProgress.filter((a) => a.segmentation.includes("Transversal"));
  const specificAreas = metrics.areaProgress.filter((a) => a.segmentation.includes("Específico"));

  const totalMastered = metrics.areaProgress.reduce((a, p) => a + p.masteredCount, 0);
  const totalQuestions = metrics.areaProgress.reduce((a, p) => a + p.totalCount, 0);

  // ===== P8: Análisis de rendimiento desde datos reales =====
  const examResults = studentProgress?.examResults || [];
  const qStats = studentProgress?.questionStats || {};
  const statList = Object.values(qStats);
  const areaAgg = new Map<string, { correct: number; total: number }>();
  statList.forEach((s) => {
    const key = s.thematicArea || "General";
    const cur = areaAgg.get(key) || { correct: 0, total: 0 };
    cur.correct += s.correct;
    cur.total += s.attempts;
    areaAgg.set(key, cur);
  });
  const areaPerformance = Array.from(areaAgg.entries()).map(([area, v]) => ({
    area,
    pct: v.total ? Math.round((v.correct / v.total) * 100) : 0,
    correct: v.correct,
    total: v.total,
  }));
  const sortedAreas = [...areaPerformance].sort((a, b) => b.pct - a.pct);
  const strengths = sortedAreas.filter((a) => a.pct >= 70);
  const weaknesses = sortedAreas.filter((a) => a.pct < 70);
  const avgScore = examResults.length ? Math.round(examResults.reduce((a, r) => a + r.percentage, 0) / examResults.length) : null;

  // ===== P9: Preguntas difíciles (fallos repetidos) =====
  const difficultQuestions = statList
    .filter((s) => s.incorrect >= 2)
    .sort((a, b) => b.incorrect - a.incorrect)
    .slice(0, 10);

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Perfil Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#174063] via-[#0a8fa8] to-[#00BBA7] p-6 md:p-8 text-white border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-1/3 -mb-24 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex items-center gap-5">
            <div
              className="w-20 h-20 rounded-3xl flex items-center justify-center text-white text-2xl font-black shadow-xl ring-4 ring-white/10"
              style={{ backgroundColor: user.careerColor }}
            >
              {initials}
            </div>
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <UserCircle className="w-3.5 h-3.5" />
                Mi Perfil
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">{user.fullName}</h1>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-slate-200">
                  <GraduationCap className="w-3.5 h-3.5" style={{ color: user.careerColor }} />
                  {user.careerName}
                </span>
                {groupName && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-xs font-bold text-emerald-200">
                    👥 {groupName}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-slate-200">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  {user.email}
                </span>
              </div>
            </div>
          </div>
          <div className="md:ml-auto flex items-center gap-3 flex-wrap">
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Promedio</p>
                <p className="text-lg font-extrabold text-white">{metrics.overallAverage}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-purple-500/20 text-purple-300">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Simulacros</p>
                <p className="text-lg font-extrabold text-white">{metrics.totalSimulations}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-4 py-3 flex items-center gap-3">
              <div className="p-2 rounded-xl bg-amber-500/20 text-amber-300">
                <Flame className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">Racha</p>
                <p className="text-lg font-extrabold text-white">{metrics.streakDays}d</p>
              </div>
            </div>
          </div>
        </div>

        {/* Acciones de cuenta */}
        <div className="relative z-10 mt-6 flex items-center gap-3 flex-wrap border-t border-white/10 pt-5">
          <button
            onClick={() => setChangeModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-200 text-xs font-bold transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            Cambiar Contraseña
          </button>
          {onLogout && (
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-500/15 border border-red-400/30 text-red-200 hover:bg-red-500/25 text-xs font-bold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Cerrar Sesión
            </button>
          )}
        </div>
      </div>

      {/* Resumen rápido */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Timer className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-black text-slate-900">{metrics.hoursStudied} h</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Horas de estudio</p>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-black text-slate-900">{totalMastered}/{totalQuestions}</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Preguntas dominadas</p>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-black text-slate-900">{masteryPct}%</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Dominio global</p>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <p className="text-lg font-black text-slate-900">{metrics.targetExamDate ? (metrics.targetExamDate.split(" ")[2] || metrics.targetExamDate) : "Por definir"}</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Evaluación CAYCES HUB</p>
          </div>
        </div>
      </div>

      {/* Rendimiento por Áreas: 5 bloques */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Rendimiento por Área</h2>
            <p className="text-xs text-slate-500">Tu progreso en los 5 bloques temáticos de CAYCES HUB</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Tarjetas de rendimiento por área */}
          {metrics.areaProgress.map((ap) => {
            const colors = colorMap[ap.color] || colorMap.emerald;
            const Icon = AREA_ICONS[ap.area] || Activity;
            const card = areaCardMap[ap.area];
            const stateLabel =
              ap.progressPercent >= 85 ? "Dominado" : ap.progressPercent >= 60 ? "En progreso" : "Reforzar";
            const stateColor =
              ap.progressPercent >= 85
                ? "text-emerald-700 bg-emerald-100"
                : ap.progressPercent >= 60
                ? "text-blue-700 bg-blue-100"
                : "text-amber-700 bg-amber-100";
            return (
              <div
                key={ap.area}
                className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 overflow-hidden"
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${colors.soft}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 leading-tight truncate">{ap.area}</h3>
                        <p className="text-[10px] text-slate-400 font-semibold">{ap.segmentation}</p>
                      </div>
                    </div>
                    <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${stateColor}`}>
                      {stateLabel}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500">{ap.masteredCount}/{ap.totalCount} preguntas</span>
                      <span className="text-slate-900">{ap.progressPercent}%</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${colors.bar}`}
                        style={{ width: `${ap.progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {card && (
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold border-t border-slate-100 pt-3">
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-emerald-500" />
                        {card.completedContents}/{card.totalContents} contenidos
                      </span>
                      <span className="flex items-center gap-1">
                        <Activity className="w-3 h-3" />
                        {card.state === "completado" ? "Completado" : card.lastActivity}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Maestría Transversal vs Específico */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Temas Transversales (85%)</h3>
              <p className="text-xs text-slate-500">Bloque común del examen</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-500">Dominio transversal</span>
              <span className="text-emerald-700">{metrics.transversalMastery}%</span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all" style={{ width: `${metrics.transversalMastery}%` }} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {transversalAreas.map((a) => (
              <div key={a.area} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                <p className="text-[10px] font-bold text-slate-400 truncate">{a.area}</p>
                <p className="text-sm font-extrabold text-slate-900">{a.progressPercent}%</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Temas Específicos (15%)</h3>
              <p className="text-xs text-slate-500">Bloque según carrera</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-500">Dominio específico</span>
              <span className="text-purple-700">{metrics.specificMastery}%</span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-purple-500 to-violet-400 transition-all" style={{ width: `${metrics.specificMastery}%` }} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {specificAreas.map((a) => (
              <div key={a.area} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                <p className="text-[10px] font-bold text-slate-400 truncate">{a.area}</p>
                <p className="text-sm font-extrabold text-slate-900">{a.progressPercent}%</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Análisis de rendimiento: Fortalezas y áreas a reforzar */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Análisis de rendimiento</h2>
            <p className="text-xs text-slate-500">Basado en tus simulacros y respuestas reales</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
          {/* Fortalezas */}
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-emerald-700 flex items-center gap-2">
              <Award className="w-4 h-4" /> Tus fortalezas
            </h3>
            {strengths.length === 0 && (
              <p className="text-xs font-semibold text-slate-400">
                Aún no tienes suficientes respuestas registradas. Realiza un simulacro para ver tu análisis.
              </p>
            )}
            <div className="space-y-2">
              {strengths.map((s) => (
                <div key={s.area} className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-100 px-3 py-2">
                  <span className="text-xs font-bold text-slate-800 truncate">{s.area}</span>
                  <span className="text-xs font-extrabold text-emerald-700">{s.pct}% ({s.correct}/{s.total})</span>
                </div>
              ))}
            </div>
          </div>

          {/* Áreas a reforzar */}
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-amber-700 flex items-center gap-2">
              <Target className="w-4 h-4" /> Áreas a reforzar
            </h3>
            {weaknesses.length === 0 && (
              <p className="text-xs font-semibold text-slate-400">
                ¡Sin áreas críticas! Sigue practicando para consolidar tu dominio.
              </p>
            )}
            <div className="space-y-2">
              {weaknesses.map((s) => (
                <div key={s.area} className="flex items-center justify-between rounded-xl bg-amber-50 border border-amber-100 px-3 py-2">
                  <span className="text-xs font-bold text-slate-800 truncate">{s.area}</span>
                  <span className="text-xs font-extrabold text-amber-700">{s.pct}% ({s.correct}/{s.total})</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {avgScore !== null && (
          <div className="rounded-3xl bg-gradient-to-r from-[#174063] to-[#0a8fa8] border border-[#174063] text-white p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-300">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-bold text-slate-300 uppercase tracking-wider">Promedio en simulacros</p>
              <p className="text-2xl font-black text-white">
                {avgScore}%{" "}
                <span className="text-sm font-bold text-slate-300">
                  ({examResults.length} {examResults.length === 1 ? "simulacro" : "simulacros"} completados)
                </span>
              </p>
            </div>
            <div className={`text-xs font-extrabold px-3 py-1.5 rounded-full ${avgScore >= 70 ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"}`}>
              {avgScore >= 70 ? "Vas por buen camino" : "Sigue practicando, tú puedes"}
            </div>
          </div>
        )}
      </div>

      {/* Mis preguntas difíciles */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Mis preguntas difíciles</h2>
            <p className="text-xs text-slate-500">Las preguntas que más se te han fallado en tus simulacros</p>
          </div>
        </div>

        {difficultQuestions.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-8 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <p className="text-sm font-bold text-slate-700">¡No tienes preguntas difíciles registradas!</p>
            <p className="text-xs text-slate-400">Al fallar 2 veces o más una pregunta aparecerá aquí para que la repases.</p>
            {onNavigateTab && (
              <button
                onClick={() => onNavigateTab("simulacro")}
                className="mt-3 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold cursor-pointer"
              >
                Practicar con un simulacro
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {difficultQuestions.map((q) => (
              <div key={q.questionId} className="rounded-2xl bg-white border border-slate-200 shadow-sm p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-bold text-slate-900 flex-1 line-clamp-2">{q.stem || `Pregunta ${q.questionId}`}</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-extrabold px-2 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                      {q.incorrect} fallos
                    </span>
                    <span className="text-[10px] font-extrabold px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {q.correct} aciertos
                    </span>
                  </div>
                </div>
                {q.thematicArea && (
                  <p className="text-[11px] font-semibold text-slate-400 mt-1.5">{q.thematicArea}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Cambiar Contraseña */}
      {changeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-600">
                  <Lock className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Cambiar Contraseña</h3>
                  <p className="text-[11px] text-slate-500">Verifica tu contraseña actual para continuar</p>
                </div>
              </div>
              <button onClick={resetChangeModal} className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Contraseña Actual
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showPw ? "text" : "password"}
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    placeholder="Tu contraseña actual"
                    className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Nueva Contraseña
                </label>
                <input
                  type={showPw ? "text" : "password"}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Confirmar Nueva Contraseña
                </label>
                <input
                  type={showPw ? "text" : "password"}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  placeholder="Repite la nueva contraseña"
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                />
              </div>

              {changeError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                  <Shield className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{changeError}</span>
                </div>
              )}

              {changeSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{changeSuccess}</span>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetChangeModal}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={changing}
                  className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-md shadow-purple-700/20 flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {changing ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Actualizando...
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-3.5 h-3.5" />
                      Actualizar
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
