import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { ErrorBoundary } from "./ErrorBoundary";
import { InstallAppBanner } from "./components/InstallAppBanner";

const BUILD_TAG = "v3.6-no-reload";
console.log(`[Aula] Build ${BUILD_TAG}`);

const rootEl = document.getElementById("root")!;

// UN SOLO ROOT para toda la vida de la app.
// Crear un segundo root sobre el mismo contenedor mientras el primero sigue
// vivo provocaba que el root viejo intentara borrar nodos del root nuevo
// ("removeChild is not a child of this node") en cascada.
const root = createRoot(rootEl);
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

// ============================================================
// APP INSTALABLE (acceso rápido en Android e iPhone)
// ============================================================
// Capturamos el aviso de instalación de Android lo antes posible.
window.addEventListener("beforeinstallprompt", (e: Event) => {
  e.preventDefault();
  (window as any).__caycesInstallPrompt = e;
  window.dispatchEvent(new Event("cayces-install-available"));
});

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  });
}

// El banner vive en su propio contenedor, separado de la app principal.
try {
  const bannerEl = document.createElement("div");
  bannerEl.id = "cayces-install-banner";
  document.body.appendChild(bannerEl);
  createRoot(bannerEl).render(<InstallAppBanner />);
} catch {
  /* el banner es opcional, nunca debe romper la app */
}