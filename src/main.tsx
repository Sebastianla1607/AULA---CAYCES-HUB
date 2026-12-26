import { createRoot } from "react-dom/client";

const isZoomRoom = /^\/zoom-sala\/?$/i.test(window.location.pathname);

function renderBootstrapError(title: string, detail: string) {
  const root = document.getElementById("root");
  if (!root) return;
  document.body.style.margin = "0";
  document.body.style.background = "#020617";
  root.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.style.cssText =
    "min-height:100vh;display:grid;place-items:center;padding:24px;background:#020617;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;";
  const card = document.createElement("div");
  card.style.cssText =
    "max-width:440px;width:100%;background:#0f172a;border:1px solid #334155;border-radius:16px;padding:24px;text-align:center;";
  const h = document.createElement("h1");
  h.style.cssText = "margin:0 0 8px;font-size:18px;font-weight:700;";
  h.textContent = title;
  const p = document.createElement("p");
  p.style.cssText = "margin:0 0 18px;font-size:13px;line-height:1.5;color:#cbd5e1;";
  p.textContent = detail;
  const a = document.createElement("a");
  a.href = isZoomRoom ? "/?tab=en-vivo" : "/";
  a.style.cssText =
    "display:inline-flex;align-items:center;justify-content:center;padding:10px 16px;border-radius:10px;background:#0a8fa8;color:#fff;font-size:13px;font-weight:700;text-decoration:none;";
  a.textContent = isZoomRoom ? "Volver a clases en vivo" : "Reintentar";
  card.append(h, p, a);
  wrap.append(card);
  root.append(wrap);
}

const rootEl = document.getElementById("root")!;

if (isZoomRoom) {
  void import("./lib/zoomClientRoom")
    .then(({ mountZoomClientRoom }) => mountZoomClientRoom(rootEl))
    .catch(() => {
      renderBootstrapError(
        "No se pudo cargar la sala en vivo",
        "Verifica tu conexión a internet e intenta abrir nuevamente la clase desde CAYCES HUB."
      );
    });
} else {
  const BUILD_TAG = "v4.13-zoom";
  console.log(`[Aula] Build ${BUILD_TAG}`);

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

  Promise.all([
    import("./App.tsx"),
    import("./index.css"),
    import("./ErrorBoundary"),
    import("./components/InstallAppBanner"),
  ])
    .then(([{ default: App }, _css, { ErrorBoundary }, { InstallAppBanner }]) => {
      const root = createRoot(rootEl);
      root.render(
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      );

      try {
        const bannerEl = document.createElement("div");
        bannerEl.id = "cayces-install-banner";
        document.body.appendChild(bannerEl);
        createRoot(bannerEl).render(<InstallAppBanner />);
      } catch {
        /* el banner es opcional, nunca debe romper la app */
      }
    })
    .catch(() => {
      renderBootstrapError(
        "Error cargando CAYCES HUB",
        "Hubo un problema descargando los recursos de la aplicación. Recarga la página cuando recuperes conexión."
      );
    });
}
