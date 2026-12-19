import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Download, Share, PlusSquare, MoreVertical, Smartphone } from "lucide-react";

// ============================================================
// BANNER "DESCARGA LA APP" (acceso rápido / app instalable PWA)
// - Android: botón "Instalar" que agrega la app directo a la pantalla de inicio.
// - iPhone/iPad: instrucciones paso a paso (Compartir → Agregar a inicio).
// - Si ya está instalada (abierta desde el ícono) o es PC, no se muestra.
// ============================================================

const DISMISS_KEY = "cayces_install_banner_dismissed_at";
const DISMISS_DAYS = 3;

type Platform = "android" | "ios" | null;

const detectPlatform = (): Platform => {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent || "";
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && (navigator as any).maxTouchPoints > 1);
  if (isIOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  return null;
};

const isStandalone = (): boolean => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.matchMedia?.("(display-mode: fullscreen)").matches ||
    (navigator as any).standalone === true
  );
};

const wasRecentlyDismissed = (): boolean => {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
};

export const InstallAppBanner: React.FC = () => {
  const [platform] = useState<Platform>(() => detectPlatform());
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(
    () => (typeof window !== "undefined" ? (window as any).__caycesInstallPrompt : null) || null
  );
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (!platform || isStandalone() || wasRecentlyDismissed()) return;
    const t = window.setTimeout(() => setVisible(true), 1200);

    const onPrompt = () => setDeferredPrompt((window as any).__caycesInstallPrompt || null);
    const onInstalled = () => {
      setVisible(false);
      setShowGuide(false);
    };
    window.addEventListener("cayces-install-available", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("cayces-install-available", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [platform]);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setVisible(false);
    setShowGuide(false);
  };

  const handleInstall = async () => {
    if (platform === "android" && deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        (window as any).__caycesInstallPrompt = null;
        setDeferredPrompt(null);
        if (choice?.outcome === "accepted") setVisible(false);
      } catch {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  if (!visible || !platform) return null;

  return createPortal(
    <>
      {/* Banner superior */}
      <div
        className="fixed top-0 inset-x-0 z-[9990] bg-slate-950/95 backdrop-blur-md border-b-2 border-emerald-500/70 shadow-xl"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
        role="dialog"
        aria-label="Descarga la app CAYCES"
      >
        <div className="flex items-center gap-3 px-3 py-2.5 max-w-3xl mx-auto">
          <button
            type="button"
            onClick={dismiss}
            className="p-1 text-slate-400 hover:text-white shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src="/pwa-banner-icon.png"
            alt="CAYCES"
            className="w-10 h-10 rounded-xl shrink-0 border border-white/10"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-extrabold text-white leading-tight truncate">Descarga la App</p>
            <p className="text-[11px] text-slate-400 leading-tight truncate">
              Acceso rápido al CAYCES HUB
            </p>
          </div>
          <button
            type="button"
            onClick={handleInstall}
            className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-extrabold shadow-lg active:scale-95 transition-all"
          >
            <Download className="w-4 h-4" />
            {platform === "android" && deferredPrompt ? "Instalar" : "Descargar"}
          </button>
        </div>
      </div>

      {/* Guía paso a paso (iPhone, o Android sin instalación automática) */}
      {showGuide && (
        <div
          className="fixed inset-0 z-[9995] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"
            style={{ marginBottom: "env(safe-area-inset-bottom)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <img src="/pwa-banner-icon.png" alt="CAYCES" className="w-12 h-12 rounded-2xl" />
              <div className="min-w-0 flex-1">
                <p className="text-base font-extrabold text-slate-900">Instala CAYCES en tu celular</p>
                <p className="text-xs text-slate-500">
                  Sin Play Store ni App Store. Gratis y en segundos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {platform === "ios" ? (
              <ol className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shrink-0">1</span>
                  <span>
                    Abre esta página en <b>Safari</b> y toca el botón <b>Compartir</b>{" "}
                    <Share className="inline w-4 h-4 text-sky-600 -mt-1" /> (abajo en la barra).
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shrink-0">2</span>
                  <span>
                    Desliza y elige <b>"Agregar a inicio"</b>{" "}
                    <PlusSquare className="inline w-4 h-4 text-slate-700 -mt-1" />.
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shrink-0">3</span>
                  <span>
                    Toca <b>"Agregar"</b>. ¡Listo! El ícono <b>CAYCES</b> aparecerá en tu pantalla como una app.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shrink-0">1</span>
                  <span>
                    Abre esta página en <b>Google Chrome</b> y toca el menú{" "}
                    <MoreVertical className="inline w-4 h-4 text-slate-700 -mt-1" /> (arriba a la derecha).
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shrink-0">2</span>
                  <span>
                    Elige <b>"Instalar aplicación"</b> o <b>"Agregar a pantalla principal"</b>{" "}
                    <Smartphone className="inline w-4 h-4 text-slate-700 -mt-1" />.
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white text-xs font-black flex items-center justify-center shrink-0">3</span>
                  <span>
                    Confirma con <b>"Instalar"</b>. ¡Listo! El ícono <b>CAYCES</b> aparecerá en tu celular.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full py-3 rounded-2xl bg-slate-900 text-white text-sm font-extrabold active:scale-[0.98] transition-all"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>,
    document.body
  );
};

export default InstallAppBanner;
