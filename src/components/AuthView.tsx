import React, { useEffect, useMemo, useState } from "react";
import {
  Stethoscope,
  HeartPulse,
  Smile,
  Baby,
  Pill,
  Dna,
  Apple,
  Microscope,
  Brain,
  HandHeart,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  User,
  Mail,
  Lock,
  Phone,
  ShieldCheck,
  MessageCircle,
  Loader2,
  CheckCircle2,
  GraduationCap,
  Sparkles,
  Building2,
  ExternalLink,
} from "lucide-react";
import { CAREERS, Career } from "../data/careers";
import { api, AuthUser } from "../lib/api";

const ICON_MAP: Record<string, React.ElementType> = {
  HeartPulse,
  Smile,
  Baby,
  Pill,
  Dna,
  Apple,
  Microscope,
  Stethoscope,
  Brain,
  HandHeart,
};

// Cada posición corresponde a una fotografía dentro del mosaico 5 × 2.
// Así se conserva una sola imagen optimizada sin repetir diez descargas.
// Versiones ligeras (800x600) de las imágenes de carrera para que el deslizamiento sea fluido en el celular.
// Si el administrador cambia una imagen, su versión ("v") ya no coincide y se usa la nueva original.
const OPTIMIZED_CAREER_IMAGES: Record<string, string> = {
  "biologia": "2026-11-01T18:02:06.000Z",
  "enfermeria": "2026-11-01T17:24:07.000Z",
  "farmacia-bioquimica": "2026-11-01T18:02:11.000Z",
  "medicina": "2026-11-01T18:02:24.000Z",
  "nutricion": "2026-11-01T18:02:20.000Z",
  "obstetricia": "2026-11-01T18:01:59.000Z",
  "odontologia": "2026-11-01T18:01:54.000Z",
  "psicologia": "2026-11-02T13:23:39.000Z",
  "tecnologia-medica": "2026-11-02T15:50:40.000Z",
  "trabajo-social": "2026-11-02T15:49:11.000Z"
};

const CAREER_IMAGE_POSITION: Record<string, string> = {
  enfermeria: "0% 0%",
  odontologia: "25% 0%",
  obstetricia: "50% 0%",
  "farmacia-bioquimica": "75% 0%",
  biologia: "100% 0%",
  nutricion: "0% 100%",
  "tecnologia-medica": "25% 100%",
  medicina: "50% 100%",
  "trabajo-social": "75% 100%",
  psicologia: "100% 100%",
};

type AuthStep = "select" | "login" | "register" | "success" | "admin";

interface AuthViewProps {
  onAuthenticated: (user: AuthUser, token: string) => void;
  initialEmail?: string;
}

interface CareerAuthHeaderProps {
  career: Career;
  imageUrl?: string;
  title: string;
  subtitle: string;
  backLabel: string;
  onBack: () => void;
}

const CareerAuthHeader: React.FC<CareerAuthHeaderProps> = ({ career, imageUrl, title, subtitle, backLabel, onBack }) => (
  <section className="relative min-h-[248px] overflow-hidden bg-slate-950 p-6 sm:p-8 text-white">
    <div
      className="absolute inset-0 bg-cover"
      style={{
        backgroundImage: imageUrl ? `url("${imageUrl}")` : "url('/encaps-career-cards-v1.png')",
        backgroundSize: imageUrl ? "cover" : "500% 200%",
        backgroundPosition: imageUrl ? "center" : (CAREER_IMAGE_POSITION[career.slug] || "0% 0%"),
      }}
    />
    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/65 to-slate-950/15" />
    <div className="relative z-10 flex h-full min-h-[200px] flex-col justify-between">
      <button onClick={onBack} className="inline-flex w-fit items-center gap-1.5 text-xs font-bold text-white/90 transition-colors hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
      </button>
      <div>
        <span className="inline-flex items-center rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-extrabold tracking-wide text-white backdrop-blur-sm">
          {career.shortName}
        </span>
        <h2 className="mt-3 text-2xl font-black leading-tight tracking-tight sm:text-3xl">{title}</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-100">{subtitle}</p>
      </div>
    </div>
  </section>
);

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated, initialEmail }) => {
  const [step, setStep] = useState<AuthStep>("select");
  const [career, setCareer] = useState<Career | null>(null);
  const [loginEmail, setLoginEmail] = useState(initialEmail || "");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [registerData, setRegisterData] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    // Honeypot field (hidden from humans, filled by bots)
    website: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loginImages, setLoginImages] = useState<Record<string, string>>({});
  const [requestingTrial, setRequestingTrial] = useState(false);

  useEffect(() => {
    api.getLoginImages()
      .then((response) => setLoginImages(response.images || {}))
      .catch(() => setLoginImages({}));
  }, []);

  // ===== Acceso de administrador (oculto para los alumnos) =====
  // Se abre con ?admin en la URL, tocando 5 veces el logo o con el escudo discreto del pie.
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminError, setAdminError] = useState("");
  const [logoTaps, setLogoTaps] = useState<number[]>([]);
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.has("admin") || window.location.hash === "#admin") {
        setStep("admin");
        return;
      }
      const rawCareer = (q.get("carrera") || q.get("career") || "").trim().toLowerCase();
      if (rawCareer) {
        const matched = CAREERS.find((c) => c.slug === rawCareer);
        if (matched) {
          setCareer(matched);
          setStep("login");
          setLoginError("");
        }
      }
    } catch { /* noop */ }
  }, []);
  const openAdminAccess = () => {
    setAdminError("");
    setCareer(null);
    setStep("admin");
  };
  const handleLogoTap = () => {
    const now = Date.now();
    const recent = [...logoTaps.filter((t) => now - t < 3000), now];
    if (recent.length >= 3) {
      setLogoTaps([]);
      openAdminAccess();
    } else {
      setLogoTaps(recent);
    }
  };
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError("");
    setLoading(true);
    try {
      const res = await api.adminLogin({ email: adminEmail, password: adminPassword });
      onAuthenticated(res.user, res.token);
    } catch (err: any) {
      setAdminError(err?.message || "No se pudo validar el acceso de administrador.");
    } finally {
      setLoading(false);
    }
  };

  const activeCareer = useMemo(() => career, [career]);
  const careerImage = (careerItem: Career) => {
    const original = loginImages[careerItem.slug] || "";
    const optimizedVersion = OPTIMIZED_CAREER_IMAGES[careerItem.slug];
    if (original && optimizedVersion) {
      try {
        const version = new URL(original, window.location.origin).searchParams.get("v");
        if (version === optimizedVersion) return `/login-opt/${careerItem.slug}.jpg`;
      } catch { /* usa la original */ }
    }
    return original;
  };
  const heroImage = loginImages.hero || "/encaps-hero-careers-v1.png";

const goBack = () => {
    setError("");
    setSuccessMessage("");
    if (step === "login" || step === "register" || step === "success" || step === "admin") {
      setStep("select");
      setCareer(null);
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has("carrera") || url.searchParams.has("career")) {
          url.searchParams.delete("carrera");
          url.searchParams.delete("career");
          window.history.replaceState({}, "", url.pathname + url.search + url.hash);
        }
      } catch { /* noop */ }
    }
  };

  const handleSelectCareer = (c: Career) => {
    setCareer(c);
    setStep("login");
    setLoginError("");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoading(true);
    try {
      const res = await api.login({ email: loginEmail, password: loginPassword });
      onAuthenticated(res.user, res.token);
    } catch (err: any) {
      if (err?.message?.toLowerCase().includes("activad") || err?.message?.toLowerCase().includes("whatsapp")) {
        setLoginError("Tu cuenta está pendiente de activación. Nuestro equipo te contactará por WhatsApp.");
      } else {
        setLoginError(err?.message || "Error al iniciar sesión.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    // Honeypot check: if filled, it's a bot
    if (registerData.website) {
      // Silently succeed but don't create account (bot detected)
      setSuccessMessage("Cuenta registrada correctamente. Nuestro equipo se ha puesto en contacto con usted vía WhatsApp para activar su cuenta.");
      setStep("success");
      return;
    }

    if (registerData.password !== registerData.confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    if (!career) return;
    setLoading(true);
    try {
      const res = await api.register({
        fullName: registerData.fullName,
        email: registerData.email,
        phone: registerData.phone,
        careerSlug: career.slug,
        password: registerData.password,
      });
      setSuccessMessage("Cuenta registrada exitosamente. Nuestro equipo se pondrá en contacto vía WhatsApp para activar su cuenta.");
      setStep("success");
    } catch (err: any) {
      setError(err?.message || "Error al registrar.");
    } finally {
      setLoading(false);
    }
  };

  const requestFreeTrial = async () => {
    if (requestingTrial) return;
    setRequestingTrial(true);
    try {
      // El panel recibirá una solicitud pendiente; el mensaje conserva los
      // datos reales escritos por la persona, sin textos de ejemplo.
      await api.requestFreeTrial(registerData.email);
    } catch {
      // WhatsApp sigue siendo la vía de contacto aunque la red falle justo
      // antes de registrar la solicitud en el panel.
    } finally {
      setRequestingTrial(false);
      const message = `Hola, soy ${registerData.fullName.trim()}. Me registré con el número ${registerData.phone.trim()} y quiero solicitar mi prueba gratuita de la nueva plataforma CAYCES.`;
      window.open(`https://wa.me/51973020673?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    }
  };

  // ======================= RENDER =======================
  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-slate-950 text-slate-100 font-sans antialiased">
      {/* Hero comercial: la imagen tiene espacio limpio a la izquierda para conservar legibilidad. */}
      <div
        className="hidden xl:flex flex-col justify-between w-[43%] min-h-screen p-10 2xl:p-14 relative overflow-hidden bg-slate-950 bg-cover bg-[65%_center]"
        style={{ backgroundImage: `url("${heroImage}")` }}
      >
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/90 to-slate-950/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/30" />

        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <button type="button" onClick={handleLogoTap} className="hub-logo-tile" aria-label="CAYCES HUB">
              <img src="/cayces-hub-logo.png" alt="CAYCES" className="h-9 w-9 object-contain" />
            </button>
            <div>
              <p className="hub-display text-2xl leading-none">
                CAYCES <span className="hub-grad-text">HUB</span>
              </p>
              <p className="text-xs text-slate-300 font-semibold mt-1">Preparación SERUMS • Salud</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-extrabold tracking-wide text-emerald-200 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5" /> CAYCES HUB · PREPARACIÓN SERUMS
          </div>
          <h1 className="text-4xl 2xl:text-5xl font-black leading-[1.06] tracking-tight">
            Tu carrera merece una preparación <span className="text-emerald-300">extraordinaria.</span>
          </h1>
          <p className="text-base leading-relaxed text-slate-200/85">
            Todo tu material de preparación profesional, organizado para estudiar con claridad y seguridad.
          </p>
          <ul className="grid gap-2.5 text-sm text-slate-200 sm:grid-cols-2">
            {[
              "Clases grabadas y documentos de apoyo",
              "Simulacros tipo ENCAPS y exámenes",
              "Normas MINSA por Direcciones",
              "Áreas temáticas y repaso de banqueo",
              "Base legal y normativa MINSA",
              "Material organizado por especialidad",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                </span>
                {t}
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            {[['10', 'carreras'], ['24/7', 'aula virtual'], ['100%', 'a tu ritmo']].map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/10 px-3 py-3 backdrop-blur-sm">
                <p className="text-lg font-black text-white">{value}</p>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-300">{label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-500">
          <Building2 className="w-3.5 h-3.5" />
          <span>Ministerio de Salud del Perú • EdTech Plataforma</span>
        </div>
      </div>

      {/* Auth panel */}
      <div className="flex-1 flex flex-col items-center justify-center px-5 sm:px-8 xl:px-10 py-8 overflow-y-auto bg-slate-100 text-slate-800 relative">
        <div className="pointer-events-none absolute hidden lg:block -top-32 -right-32 h-96 w-96 rounded-full bg-sky-200/50 blur-3xl" />
        <div className="pointer-events-none absolute hidden lg:block -bottom-32 -left-24 h-80 w-80 rounded-full bg-emerald-200/40 blur-3xl" />
        <div className="w-full max-w-5xl relative z-10">
          {/* Mobile brand */}
          <div className="lg:hidden flex items-center justify-center gap-2.5 mb-6">
            <button type="button" onClick={handleLogoTap} className="hub-logo-tile" aria-label="CAYCES HUB">
              <img src="/cayces-hub-logo.png" alt="CAYCES" className="h-9 w-9 object-contain" />
            </button>
            <div>
              <p className="hub-display text-2xl leading-none text-[#174063]">
                CAYCES <span className="hub-grad-text">HUB</span>
              </p>
              <p className="text-[11px] font-semibold text-slate-500 mt-1">Preparación SERUMS • Salud</p>
            </div>
          </div>

          {/* ============ STEP: SELECT CAREER ============ */}
          {step === "select" && (
            <div>
              <div className="mb-6 rounded-[2rem] border border-slate-200 bg-white/80 p-5 sm:p-7 shadow-xl shadow-slate-200/50 overflow-hidden relative">
                <div className="absolute right-0 top-0 h-28 w-52 bg-gradient-to-bl from-emerald-100 via-cyan-50 to-transparent" />
                <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 text-emerald-300 text-[11px] font-bold mb-3">
                  <GraduationCap className="w-3.5 h-3.5" />
                  CAYCES HUB
                    </div>
                    <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                      Elige tu <span className="text-emerald-600">carrera</span> y empieza.
                    </h2>
                    <p className="text-sm sm:text-base text-slate-500 mt-2 max-w-xl">
                      Una experiencia de preparación hecha para tu profesión y tu meta profesional.
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-2 rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 border border-emerald-100">
                    <Sparkles className="h-4 w-4" /> Selecciona y continúa
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {CAREERS.map((c) => {
                  const customImage = careerImage(c);
                  return (
                    <button
                      key={c.slug}
                      onClick={() => handleSelectCareer(c)}
                      className="group relative overflow-hidden rounded-[1.55rem] border border-slate-200 bg-white text-left shadow-sm transition-[transform,box-shadow,border-color] duration-300 [touch-action:manipulation] lg:hover:-translate-y-1 hover:border-emerald-200 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-emerald-200"
                      style={{ ["--career" as string]: c.color }}
                    >
                      <div className="relative aspect-[4/3] overflow-hidden border-b border-slate-100 bg-slate-100">
                        {customImage ? (
                          <img
                            src={customImage}
                            alt={`Imagen de ${c.shortName}`}
                            width={800}
                            height={600}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                          />
                        ) : (
                          <div
                            className="h-full w-full bg-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                            style={{
                              backgroundImage: "url('/encaps-career-cards-v1.png')",
                              backgroundSize: "500% 200%",
                              backgroundPosition: CAREER_IMAGE_POSITION[c.slug] || "0% 0%",
                            }}
                          />
                        )}
                      </div>
                      <div className="relative w-full p-5">
                        <p className="text-lg font-black leading-tight text-slate-900">{c.shortName}</p>
                        <p className="mt-1.5 min-h-9 text-xs leading-relaxed text-slate-500">{c.description}</p>
                        <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-700 transition-colors group-hover:text-emerald-600">
                          Explorar carrera <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ============ STEP: LOGIN ============ */}
          {step === "login" && activeCareer && (
            <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl shadow-slate-300/50 lg:grid lg:grid-cols-[0.88fr_1.12fr]">
              <CareerAuthHeader
                career={activeCareer}
                imageUrl={careerImage(activeCareer)}
                title="Qué bueno verte de nuevo."
                subtitle={`Ingresa a tu aula de ${activeCareer.shortName} y continúa avanzando hacia tu meta.`}
                backLabel="Cambiar carrera"
                onBack={goBack}
              />

              <form onSubmit={handleLogin} className="p-6 sm:p-8 lg:p-10 space-y-5">
                <div className="mb-7">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-600">Acceso seguro</p>
                  <h3 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Inicia sesión</h3>
                  <p className="mt-1 text-sm text-slate-500">Usa los datos registrados en CAYCES HUB.</p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Correo electrónico</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition-all"
                      style={{ ["--tw-ring-color" as string]: `${activeCareer.color}33` }}
                      onFocus={(e) => (e.currentTarget.style.borderColor = activeCareer.color)}
                      onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Contraseña</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all"
                      onFocus={(e) => (e.currentTarget.style.borderColor = activeCareer.color)}
                      onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                    />
                  </div>
                </div>

                {loginError && (
                  <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2.5">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl py-3.5 text-sm font-bold text-white shadow-lg transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2"
                  style={{ backgroundColor: activeCareer.color }}
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><User className="w-4 h-4" /> Ingresar al aula</>}
                </button>

                <div className="border-t border-slate-100 pt-5 text-xs">
                  <button
                    type="button"
                    onClick={() => setStep("register")}
                    className="font-bold text-slate-700 hover:underline"
                    style={{ color: activeCareer.color }}
                  >
                    ¿No tienes cuenta? Regístrate
                  </button>
                  <a
                    href="https://wa.me/51973020673?text=Hola%2C%20necesito%20recuperar%20mi%20contrase%C3%B1a%20de%20CAYCES%20HUB."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 flex w-fit items-center gap-1 font-semibold text-slate-500 transition-colors hover:text-emerald-700"
                  >
                    ¿Olvidaste tu contraseña? Solicita ayuda segura por WhatsApp <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </form>
            </div>
          )}

          {/* ============ STEP: REGISTER ============ */}
          {step === "register" && activeCareer && (
            <div className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl shadow-slate-300/50 lg:grid lg:grid-cols-[0.88fr_1.12fr]">
              <CareerAuthHeader
                career={activeCareer}
                imageUrl={careerImage(activeCareer)}
                title="Empieza tu preparación."
                subtitle={`Crea tu acceso para ${activeCareer.shortName}; nuestro equipo te ayudará a activarlo.`}
                backLabel="Cambiar carrera"
                onBack={goBack}
              />

              <form onSubmit={handleRegister} className="p-6 sm:p-8 lg:p-10 space-y-3.5">
                <div className="mb-7">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-600">Nuevo acceso</p>
                  <h3 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Crea tu cuenta</h3>
                  <p className="mt-1 text-sm text-slate-500">Completa tus datos para solicitar la activación.</p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Nombres y apellidos</label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={registerData.fullName}
                      onChange={(e) => setRegisterData({ ...registerData, fullName: e.target.value })}
                      placeholder="Ej: Juan Pérez García"
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all"
                      onFocus={(e) => (e.currentTarget.style.borderColor = activeCareer.color)}
                      onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Correo electrónico</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={registerData.email}
                      onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                      placeholder="tu@correo.com"
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all"
                      onFocus={(e) => (e.currentTarget.style.borderColor = activeCareer.color)}
                      onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">WhatsApp (con código de país)</label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={registerData.phone}
                      onChange={(e) => setRegisterData({ ...registerData, phone: e.target.value })}
                      placeholder="+51 999 999 999"
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all"
                      onFocus={(e) => (e.currentTarget.style.borderColor = activeCareer.color)}
                      onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">Contraseña</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={registerData.password}
                        onChange={(e) => setRegisterData({ ...registerData, password: e.target.value })}
                        placeholder="Mín. 6 caracteres"
                        className="w-full pl-8 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all"
                        onFocus={(e) => (e.currentTarget.style.borderColor = activeCareer.color)}
                        onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">Confirmar</label>
                    <div className="relative">
                      <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={registerData.confirmPassword}
                        onChange={(e) => setRegisterData({ ...registerData, confirmPassword: e.target.value })}
                        placeholder="Repite la contraseña"
                        className="w-full pl-8 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-all"
                        onFocus={(e) => (e.currentTarget.style.borderColor = activeCareer.color)}
                        onBlur={(e) => (e.currentTarget.style.borderColor = "")}
                      />
                    </div>
                  </div>
                </div>

                {error && (
                  <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2.5">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl text-white font-bold text-sm flex items-center justify-center gap-2 transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-60 shadow-lg"
                  style={{ backgroundColor: activeCareer.color }}
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><GraduationCap className="w-4 h-4" /> Crear mi cuenta</>}
                </button>

                {/* Honeypot field (invisible to humans, traps bots) */}
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={registerData.website}
                  onChange={(e) => setRegisterData({ ...registerData, website: e.target.value })}
                  style={{ display: "none", position: "absolute", left: "-9999px" }}
                  aria-hidden="true"
                />

                <p className="text-center text-xs text-slate-500">
                  Nuestro equipo te contactará por WhatsApp para activar tu cuenta.
                </p>
              </form>
            </div>
          )}

          {/* ============ STEP: SUCCESS (WhatsApp) ============ */}
          {step === "success" && (
            <section className="relative overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl shadow-slate-300/60">
              <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-r from-slate-950 via-slate-900 to-cyan-950" />
              <div className="absolute -left-16 top-0 h-48 w-48 rounded-full bg-emerald-400/20 blur-3xl" />
              <div className="absolute -right-12 top-3 h-40 w-40 rounded-full bg-cyan-400/15 blur-3xl" />

              <div className="relative grid gap-0 lg:grid-cols-[0.76fr_1.24fr]">
                <div className="relative order-2 flex min-h-[585px] flex-col overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-6 py-7 sm:px-9 lg:order-1 lg:min-h-[625px] lg:px-8 lg:py-9">
                  <div className="relative z-10 mx-auto max-w-[18rem] text-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-400/10 px-3 py-1.5 text-[10px] font-extrabold tracking-[0.14em] text-emerald-200">
                      <Sparkles className="h-3.5 w-3.5" /> ¡BIENVENIDO A CAYCES HUB!
                    </span>
                    <h2 className="mt-4 text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">¡Tu lugar ya está reservado!</h2>
                    <p className="mt-3 text-sm leading-relaxed text-slate-300">Nuestro equipo revisará tu registro y te ayudará a activar el acceso.</p>
                  </div>
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-slate-950 via-slate-950/70 to-transparent" />
                  <div className="relative z-10 flex min-h-[305px] flex-1 items-end justify-center py-2 sm:min-h-[335px] lg:min-h-[375px]">
                    <img
                      src="/cayces-wolf-support.png"
                      alt="Mascota de CAYCES HUB, lista para ayudarte"
                      className="pointer-events-none h-[330px] max-w-full object-contain object-bottom drop-shadow-[0_20px_24px_rgba(0,0,0,0.42)] sm:h-[385px] lg:h-[475px]"
                    />
                  </div>
                  <div className="relative z-10 mx-auto w-full max-w-sm text-center">
                    <p className="text-sm font-black text-amber-200">🎁 ¡Aún no te vayas!</p>
                    <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-slate-200">Tenemos un regalo para ti: prueba gratis nuestra nueva plataforma.</p>
                    <button type="button" onClick={() => { void requestFreeTrial(); }} disabled={requestingTrial} className="mt-3 w-full rounded-xl bg-amber-400 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition-all hover:-translate-y-0.5 hover:bg-amber-300 focus:outline-none focus:ring-4 focus:ring-amber-200/50 active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60">
                      {requestingTrial ? "Abriendo…" : "Quiero mi prueba gratuita"}
                    </button>
                  </div>
                </div>

                <div className="order-1 p-6 sm:p-9 lg:order-2 lg:p-10">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                      <CheckCircle2 className="h-7 w-7" />
                    </div>
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-emerald-600">Registro confirmado</p>
                      <h3 className="mt-1 text-2xl font-black tracking-tight text-white">¡Registro exitoso!</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-200">Recibirás la activación por WhatsApp. Es el último paso antes de comenzar tus estudios.</p>
                    </div>
                  </div>

                  <div className="mt-7 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-xs font-black text-white">1</span>
                      <p className="mt-3 text-xs font-extrabold text-emerald-950">Registro recibido</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-emerald-800">Tus datos ya se enviaron correctamente.</p>
                    </div>
                    <div className="rounded-2xl border border-cyan-100 bg-cyan-50/70 p-4">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-600 text-xs font-black text-white">2</span>
                      <p className="mt-3 text-xs font-extrabold text-cyan-950">Activa por WhatsApp</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-cyan-800">Nuestro equipo te confirmará el acceso.</p>
                    </div>
                  </div>

                  <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-center text-xs font-semibold leading-relaxed text-slate-600">¿No recibiste respuesta o deseas adelantar la activación?</p>
                    <a
                      href="https://wa.me/51973020673?text=Hola%2C%20acabo%20de%20registrarme%20en%20CAYCES%20HUB%20y%20quiero%20activar%20mi%20cuenta."
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[#16a34a] px-4 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/15 transition-all hover:bg-[#15803d] hover:-translate-y-0.5 active:translate-y-0"
                    >
                      <MessageCircle className="h-5 w-5" />
                      Escríbenos por WhatsApp
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <p className="mt-2 text-center text-[10px] text-slate-400">WhatsApp de soporte: <b>+51 973 020 673</b></p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep("login")}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-3 text-sm font-extrabold text-slate-700 transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Volver a iniciar sesión
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ============ STEP: ADMIN (acceso restringido) ============ */}
          {step === "admin" && (
            <div className="mx-auto max-w-md overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl shadow-slate-300/50">
              <div className="relative bg-gradient-to-br from-[#0f2e48] via-[#174063] to-[#0a8fa8] p-6 text-white">
                <button type="button" onClick={goBack} className="inline-flex items-center gap-1.5 text-xs font-bold text-white/85 hover:text-white">
                  <ArrowLeft className="h-3.5 w-3.5" /> Volver
                </button>
                <div className="mt-4 flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
                    <ShieldCheck className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-cyan-200">Acceso restringido</p>
                    <h2 className="text-xl font-black">Administrador CAYCES HUB</h2>
                  </div>
                </div>
              </div>
              <form onSubmit={handleAdminLogin} className="space-y-4 p-6">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-600">Usuario administrador (correo)</label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input type="email" required autoComplete="username" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="admin@correo.com" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0a8fa8] focus:outline-none focus:ring-2 focus:ring-cyan-200" />
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-600">Contraseña</label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input type="password" required autoComplete="current-password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="••••••••" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0a8fa8] focus:outline-none focus:ring-2 focus:ring-cyan-200" />
                  </div>
                </div>
                {adminError && (
                  <p className="rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-600">{adminError}</p>
                )}
                <button type="submit" disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#174063] py-3.5 text-sm font-bold text-white shadow-lg transition-all hover:bg-[#0f2e48] disabled:opacity-60">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><ShieldCheck className="h-4 w-4" /> Ingresar como administrador</>}
                </button>
                <p className="text-center text-[11px] text-slate-400">Solo la cuenta de administración puede ingresar por aquí.</p>
              </form>
            </div>
          )}

          {/* Bottom footer */}
          <p className="text-center text-[11px] text-slate-400 mt-6 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3 h-3" />
            CAYCES HUB • Plataforma académica de salud
            {step === "select" && (
              <button type="button" onClick={openAdminAccess} title="Acceso restringido" aria-label="Acceso restringido" className="ml-1 rounded-md p-1 text-slate-300 opacity-40 transition-opacity hover:opacity-100 hover:text-[#174063]">
                <ShieldCheck className="h-3 w-3" />
              </button>
            )}
          </p>
        </div>
      </div>
    </div>
  );
};
