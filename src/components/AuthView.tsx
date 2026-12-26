import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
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
  ExternalLink,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  KeyRound,
  Gift,
} from "lucide-react";
import { CAREERS } from "../data/careers";
import { api, AuthUser } from "../lib/api";

type AuthStep = "login" | "register" | "success" | "admin";

interface AuthViewProps {
  onAuthenticated: (user: AuthUser, token: string) => void;
  initialEmail?: string;
}

const SUPPORT_WA = "51973020673";
const BRAND = "#174063";
const BRAND_TEAL = "#0a8fa8";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-[#0a8fa8] focus:bg-white focus:outline-none focus:ring-4 focus:ring-cyan-100";

const Field: React.FC<{ label: string; icon: React.ElementType; children: React.ReactNode; hint?: string }> = ({ label, icon: Icon, children, hint }) => (
  <div>
    <label className="mb-1.5 block text-xs font-bold text-slate-600">{label}</label>
    <div className="relative">
      <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      {children}
    </div>
    {hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>}
  </div>
);

const PasswordInput: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete: string;
  minLength?: number;
}> = ({ value, onChange, placeholder = "••••••••", autoComplete, minLength }) => {
  const [show, setShow] = useState(false);
  return (
    <>
      <input
        type={show ? "text" : "password"}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputClass} pr-11`}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </>
  );
};

/** Panel de marca: imagen clara de CAYCES + SERUMS (sin fotos oscuras). */
const BrandPanel: React.FC<{ onLogoTap: () => void }> = ({ onLogoTap }) => (
  <aside className="relative hidden min-h-screen w-1/2 xl:w-[56%] overflow-hidden lg:flex lg:flex-col bg-[linear-gradient(160deg,#f2fbfe_0%,#d9f3fa_45%,#b4e6f3_100%)]">
    {/* Formas suaves de fondo */}
    <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-white/70 blur-3xl" />
    <div className="pointer-events-none absolute bottom-[-10rem] right-[-8rem] h-[34rem] w-[34rem] rounded-full bg-[#00B9D3]/25 blur-3xl" />
    <div className="pointer-events-none absolute bottom-[12%] right-[2%] h-[30rem] w-[30rem] rounded-full border-[32px] border-white/45" />
    <img src="/brand/emblema-azul.png" alt="" aria-hidden="true" className="pointer-events-none absolute -bottom-10 -left-10 w-72 opacity-[0.04]" />

    <div className="relative z-10 flex items-center gap-3 p-10 2xl:p-14">
      <button type="button" onClick={onLogoTap} className="hub-logo-tile" aria-label="CAYCES HUB">
        <img src="/cayces-hub-logo.png" alt="CAYCES" className="h-9 w-9 object-contain" />
      </button>
      <div>
        <p className="hub-display text-2xl leading-none text-[#174063]">
          CAYCES <span className="hub-grad-text">HUB</span>
        </p>
        <p className="mt-1 text-xs font-semibold text-slate-500">Preparación SERUMS • Salud</p>
      </div>
    </div>

    <div className="relative z-10 flex flex-1 items-center px-10 pb-24 2xl:px-14">
      <div className="relative z-10 max-w-[18rem] xl:max-w-[21rem] 2xl:max-w-md">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#174063] px-3.5 py-1.5 text-[11px] font-extrabold tracking-[0.14em] text-cyan-200">
          <Sparkles className="h-3.5 w-3.5" /> EXAMEN SERUMS
        </span>
        <h1 className="mt-5 text-3xl font-black leading-[1.05] tracking-tight text-[#0f2e48] xl:text-4xl 2xl:text-5xl">
          Tu plaza SERUMS
          <br />
          empieza <span className="text-[#0a8fa8]">aquí.</span>
        </h1>
        <p className="mt-4 max-w-sm text-base leading-relaxed text-slate-600">
          Clases en vivo, simulacros y normativa MINSA en un solo lugar, para todas las carreras de salud.
        </p>
        <div className="mt-7 flex flex-wrap gap-2">
          {["Clases en vivo", "Simulacros", "Normativa MINSA"].map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5 rounded-full border border-white bg-white/70 px-3 py-1.5 text-xs font-bold text-[#174063] shadow-sm backdrop-blur-sm">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#0a8fa8]" /> {t}
            </span>
          ))}
        </div>
      </div>
      <img
        src="/cayces-wolf-support.png"
        alt="Lobo CAYCES, mascota de la academia"
        className="pointer-events-none absolute bottom-0 right-[-8%] h-[60%] xl:right-[-3%] xl:h-[84%] max-h-[880px] w-auto object-contain object-bottom drop-shadow-[0_30px_40px_rgba(23,64,99,0.28)]"
      />
    </div>
  </aside>
);

export const AuthView: React.FC<AuthViewProps> = ({ onAuthenticated, initialEmail }) => {
  const [step, setStep] = useState<AuthStep>("login");
  const [loginEmail, setLoginEmail] = useState(initialEmail || "");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [registerData, setRegisterData] = useState({
    fullName: "",
    email: "",
    phone: "",
    careerSlug: "",
    password: "",
    confirmPassword: "",
    acceptData: false,
    // Honeypot (oculto para personas, lo llenan los bots)
    website: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [requestingTrial, setRequestingTrial] = useState(false);
  const [preselectedCareer, setPreselectedCareer] = useState<(typeof CAREERS)[number] | null>(null);

  // ===== Acceso de administrador (oculto para los alumnos) =====
  // Se abre con ?admin en la URL, tocando 3 veces el logo o con el escudo discreto del pie.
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
          setPreselectedCareer(matched);
          setRegisterData((prev) => ({ ...prev, careerSlug: matched.slug }));
        }
      }
    } catch { /* noop */ }
  }, []);

  const clearPreselectedCareer = () => {
    setPreselectedCareer(null);
    setRegisterData((prev) => ({ ...prev, careerSlug: "" }));
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("carrera") || url.searchParams.has("career")) {
        url.searchParams.delete("carrera");
        url.searchParams.delete("career");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      }
    } catch { /* noop */ }
  };
  const openAdminAccess = () => {
    setAdminError("");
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

  const goBack = () => {
    setError("");
    setLoginError("");
    setSuccessMessage("");
    setStep("login");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    setLoading(true);
    try {
      const res = await api.login({ email: loginEmail.trim(), password: loginPassword });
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

    if (registerData.website) {
      setSuccessMessage("Cuenta registrada correctamente. Nuestro equipo se ha puesto en contacto con usted vía WhatsApp para activar su cuenta.");
      setStep("success");
      return;
    }
    if (!registerData.careerSlug) {
      setError("Selecciona tu carrera.");
      return;
    }
    if (registerData.password !== registerData.confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    if (!registerData.acceptData) {
      setError("Debes aceptar el tratamiento de tus datos personales para crear tu cuenta.");
      return;
    }
    setLoading(true);
    try {
      await api.register({
        fullName: registerData.fullName.trim(),
        email: registerData.email.trim(),
        phone: registerData.phone.trim(),
        careerSlug: registerData.careerSlug,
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
      await api.requestFreeTrial(registerData.email);
    } catch {
      // WhatsApp sigue siendo la vía de contacto aunque la red falle.
    } finally {
      setRequestingTrial(false);
      const message = `Hola, soy ${registerData.fullName.trim()}. Me registré con el número ${registerData.phone.trim()} y quiero solicitar mi prueba gratuita de la nueva plataforma CAYCES.`;
      window.open(`https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    }
  };

  const isWide = step === "success";

  // ======================= RENDER =======================
  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-white font-sans text-slate-800 antialiased">
      <BrandPanel onLogoTap={handleLogoTap} />

      <main className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-5 pb-28 pt-10 sm:px-8 lg:py-10">
        <div className={`relative z-10 w-full ${isWide ? "max-w-4xl" : "max-w-md"}`}>
          {/* Marca en celular */}
          <div className="mb-8 flex items-center justify-center gap-2.5 lg:hidden">
            <button type="button" onClick={handleLogoTap} className="hub-logo-tile" aria-label="CAYCES HUB">
              <img src="/cayces-hub-logo.png" alt="CAYCES" className="h-9 w-9 object-contain" />
            </button>
            <div>
              <p className="hub-display text-2xl leading-none text-[#174063]">
                CAYCES <span className="hub-grad-text">HUB</span>
              </p>
              <p className="mt-1 text-[11px] font-semibold text-slate-500">Preparación SERUMS • Salud</p>
            </div>
          </div>

          {/* ============ INGRESO ============ */}
          {step === "login" && (
            <div>
              {preselectedCareer && (
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-bold text-[#174063]">
                  <GraduationCap className="h-3.5 w-3.5 text-[#0a8fa8]" />
                  <span>Carrera: {preselectedCareer.name}</span>
                  <button
                    type="button"
                    onClick={clearPreselectedCareer}
                    aria-label="Quitar filtro de carrera"
                    className="ml-0.5 rounded-full px-1 text-slate-400 transition-colors hover:bg-white hover:text-slate-700"
                  >
                    ×
                  </button>
                </div>
              )}
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0a8fa8]">Aula virtual</p>
              <h2 className="mt-1 text-3xl font-black tracking-tight text-[#0f2e48]">Inicia sesión</h2>
              <p className="mt-1.5 text-sm text-slate-500">Ingresa con el correo y la contraseña de tu cuenta CAYCES HUB.</p>

              <form onSubmit={handleLogin} className="mt-8 space-y-4">
                <Field label="Correo electrónico" icon={Mail}>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className={inputClass}
                  />
                </Field>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-600">Contraseña</label>
                    <a
                      href={`https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent("Hola, necesito recuperar mi contraseña de CAYCES HUB.")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-[#0a8fa8] hover:underline"
                    >
                      ¿Olvidaste tu contraseña?
                    </a>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <PasswordInput value={loginPassword} onChange={setLoginPassword} autoComplete="current-password" />
                  </div>
                </div>

                {loginError && (
                  <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-600">
                    {loginError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-lg shadow-cyan-900/10 transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                  style={{ background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_TEAL} 100%)` }}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><LogIn className="h-4 w-4" /> Ingresar al aula</>}
                </button>
              </form>

              <div className="my-7 flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <span className="h-px flex-1 bg-slate-200" /> ¿Aún no tienes cuenta? <span className="h-px flex-1 bg-slate-200" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => { setError(""); setStep("register"); }}
                  className="flex items-center justify-center gap-2 rounded-xl border-2 border-[#174063] py-3 text-sm font-extrabold text-[#174063] transition-colors hover:bg-[#174063] hover:text-white"
                >
                  <UserPlus className="h-4 w-4" /> Crear cuenta
                </button>
                <button
                  type="button"
                  onClick={() => { setError(""); setStep("register"); }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 py-3 text-sm font-extrabold text-amber-800 transition-colors hover:bg-amber-100"
                >
                  <Gift className="h-4 w-4" /> Pedir prueba gratis
                </button>
              </div>

              <div className="mt-7 space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
                <p className="flex items-start gap-2">
                  <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  Tu cuenta es personal. No compartas tu contraseña; CAYCES nunca te la pedirá por mensaje.
                </p>
                <a
                  href={`https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent("Hola, tengo un problema para ingresar a CAYCES HUB.")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-fit items-center gap-2 font-semibold text-slate-600 hover:text-[#0a8fa8]"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> ¿Problemas para ingresar? Soporte por WhatsApp <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          )}

          {/* ============ CREAR CUENTA ============ */}
          {step === "register" && (
            <div>
              <button type="button" onClick={goBack} className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#174063]">
                <ArrowLeft className="h-3.5 w-3.5" /> Volver a iniciar sesión
              </button>
              <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0a8fa8]">Nuevo acceso</p>
              <h2 className="mt-1 text-3xl font-black tracking-tight text-[#0f2e48]">Crea tu cuenta</h2>
              <p className="mt-1.5 text-sm text-slate-500">Completa tus datos. Activamos tu acceso (o tu prueba gratuita) por WhatsApp.</p>

              <form onSubmit={handleRegister} className="mt-7 space-y-3.5" noValidate={false}>
                <Field label="Nombres y apellidos" icon={User}>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={registerData.fullName}
                    onChange={(e) => setRegisterData({ ...registerData, fullName: e.target.value })}
                    placeholder="Ej: Juan Pérez García"
                    className={inputClass}
                  />
                </Field>

                <Field label="Carrera" icon={GraduationCap}>
                  <select
                    required
                    value={registerData.careerSlug}
                    onChange={(e) => setRegisterData({ ...registerData, careerSlug: e.target.value })}
                    className={`${inputClass} appearance-none ${registerData.careerSlug ? "" : "text-slate-400"}`}
                  >
                    <option value="" disabled>Selecciona tu carrera</option>
                    {CAREERS.map((c) => (
                      <option key={c.slug} value={c.slug} className="text-slate-900">{c.name}</option>
                    ))}
                  </select>
                </Field>

                <Field label="Correo electrónico" icon={Mail}>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    inputMode="email"
                    value={registerData.email}
                    onChange={(e) => setRegisterData({ ...registerData, email: e.target.value })}
                    placeholder="tu@correo.com"
                    className={inputClass}
                  />
                </Field>

                <Field label="WhatsApp (con código de país)" icon={Phone}>
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    inputMode="tel"
                    value={registerData.phone}
                    onChange={(e) => setRegisterData({ ...registerData, phone: e.target.value })}
                    placeholder="+51 999 999 999"
                    className={inputClass}
                  />
                </Field>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field label="Contraseña" icon={Lock}>
                    <PasswordInput
                      value={registerData.password}
                      onChange={(v) => setRegisterData({ ...registerData, password: v })}
                      placeholder="Mín. 6 caracteres"
                      autoComplete="new-password"
                      minLength={6}
                    />
                  </Field>
                  <Field label="Confirmar contraseña" icon={ShieldCheck}>
                    <PasswordInput
                      value={registerData.confirmPassword}
                      onChange={(v) => setRegisterData({ ...registerData, confirmPassword: v })}
                      placeholder="Repítela"
                      autoComplete="new-password"
                      minLength={6}
                    />
                  </Field>
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                  <input
                    type="checkbox"
                    required
                    checked={registerData.acceptData}
                    onChange={(e) => setRegisterData({ ...registerData, acceptData: e.target.checked })}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#0a8fa8]"
                  />
                  <span>
                    Autorizo a Corporación CAYCES EIRL a usar mis datos solo para gestionar mi cuenta y contactarme sobre mi preparación, conforme a la Ley N.° 29733 de Protección de Datos Personales.
                  </span>
                </label>

                {error && (
                  <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-600">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-bold text-white shadow-lg shadow-cyan-900/10 transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                  style={{ background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_TEAL} 100%)` }}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <><GraduationCap className="h-4 w-4" /> Crear mi cuenta</>}
                </button>

                {/* Honeypot (invisible para personas) */}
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
                  ¿Ya tienes cuenta?{" "}
                  <button type="button" onClick={goBack} className="font-bold text-[#0a8fa8] hover:underline">Inicia sesión</button>
                </p>
              </form>
            </div>
          )}

          {/* ============ STEP: SUCCESS (WhatsApp) ============ */}
          {step === "success" && (
            <section className="relative overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl shadow-slate-300/60">
              <div className="absolute inset-x-0 top-0 h-44 sm:h-48 bg-gradient-to-r from-slate-950 via-slate-900 to-cyan-950" />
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


          {/* Pie */}
          <p className="mt-10 flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-400">
            © {new Date().getFullYear()} Corporación CAYCES • Preparación SERUMS
            {step === "login" && (
              <button type="button" onClick={openAdminAccess} title="Acceso restringido" aria-label="Acceso restringido" className="ml-1 rounded-md p-1 text-slate-300 opacity-40 transition-opacity hover:text-[#174063] hover:opacity-100">
                <ShieldCheck className="h-3 w-3" />
              </button>
            )}
          </p>
        </div>
      </main>

      {/* Botón flotante de WhatsApp */}
      <a
        href={`https://wa.me/${SUPPORT_WA}?text=${encodeURIComponent("Hola, quiero información sobre CAYCES HUB.")}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Escríbenos por WhatsApp al +51 973 020 673"
        title="WhatsApp +51 973 020 673"
        className="group fixed bottom-5 right-5 z-50 flex items-center gap-2 sm:bottom-6 sm:right-6"
      >
        <span className="pointer-events-none hidden rounded-full bg-white px-3.5 py-2 text-xs font-bold text-slate-700 opacity-0 shadow-lg ring-1 ring-slate-100 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100 sm:block sm:translate-x-2">
          ¿Dudas? Escríbenos
        </span>
        <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl shadow-emerald-600/30 transition-transform duration-300 group-hover:scale-110">
          <span className="absolute inset-0 animate-ping rounded-full bg-[#25D366] opacity-30" />
          <svg viewBox="0 0 32 32" className="relative h-7 w-7" fill="currentColor" aria-hidden="true">
            <path d="M16.04 3C9.4 3 4 8.36 4 14.96c0 2.11.56 4.17 1.62 5.99L4 29l8.27-1.6a12.1 12.1 0 0 0 3.77.6C22.68 28 28 22.64 28 16.04 28 9.4 22.68 3 16.04 3Zm0 22.86c-1.2 0-2.38-.2-3.5-.6l-.25-.09-4.9.95.98-4.75-.16-.26a9.86 9.86 0 0 1-1.52-5.15c0-5.44 4.42-9.86 9.36-9.86 5.38 0 9.8 4.42 9.8 9.86 0 5.48-4.42 9.9-9.81 9.9Zm5.4-7.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.14.3-.35.44-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.91-2.2-.24-.57-.49-.5-.67-.5h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.01-1.04 2.47s1.06 2.87 1.21 3.07c.15.2 2.09 3.19 5.07 4.47.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
          </svg>
        </span>
      </a>
    </div>
  );
};
