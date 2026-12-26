import { liveApi } from "./liveApi";

const DEFAULT_ZOOM_VER = "6.10.5";

declare global {
  interface Window {
    ZoomMtg?: {
      setZoomJSLib: (path: string, dir: string) => void;
      preLoadWasm: () => void;
      prepareWebSDK: () => void;
      i18n?: { load?: (lang: string) => void; reload?: (lang: string) => void };
      init: (cfg: any) => void;
      join: (cfg: any) => void;
    };
    "@zoom/meetingsdk"?: {
      ZoomMtg?: Window["ZoomMtg"];
    };
  }
}

function resolveZoomVersion(url?: string): string {
  const m = url?.match(/\/(\d+\.\d+\.\d+)\//);
  return m?.[1] || DEFAULT_ZOOM_VER;
}

function toClientViewScriptUrl(primary: string | undefined, ver: string): string {
  const fallback = `https://source.zoom.us/${ver}/zoom-meeting-${ver}.min.js`;
  const raw = (primary || "").trim();
  if (!raw) return fallback;
  const candidate = raw.replace(/zoom-meeting-embedded-/i, "zoom-meeting-");
  return /^https:\/\/source\.zoom\.us\/[\w./-]+$/i.test(candidate) ? candidate : fallback;
}

function explainZoomError(err: any, canHost = false): string {
  const code = err?.errorCode ?? err?.code ?? "";
  const rawReason = String(err?.reason || err?.result || err?.message || "").trim();
  const low = rawReason.toLowerCase();
  const suffix = code || rawReason ? ` (código Zoom: ${code || "—"} · ${rawReason || "sin detalle"})` : "";

  if (String(code) === "-3000" || low.includes("connection error")) {
    return `No se pudo establecer conexión de red con los servidores de Zoom. Revisa que no haya bloqueadores activos e intenta de nuevo.${suffix}`;
  }
  if (String(code) === "3712" || String(code) === "3622" || String(code) === "200" || low.includes("signature") || low.includes("apikey")) {
    return `Firma o credenciales SDK inválidas. Verifica en el servidor ZOOM_SDK_KEY y ZOOM_SDK_SECRET de tu General App con Meeting SDK.${suffix}`;
  }
  if (String(code) === "4011" || low.includes("cross account")) {
    return `La app de Zoom debe usar reuniones creadas dentro de la misma cuenta de Zoom mientras esté en desarrollo.${suffix}`;
  }
  if (String(code) === "4012" || String(code) === "13296" || low.includes("anonymous join")) {
    return `Zoom bloqueó el ingreso desde navegador para esta reunión.${suffix}`;
  }
  if (String(code) === "3008" || low.includes("not start")) {
    return canHost
      ? `La reunión aún no está iniciada en Zoom o no pudo abrirse como anfitrión desde el navegador. Pulsa «Volver a Clases en vivo» y usa «Iniciar como anfitrión (Admin)».${suffix}`
      : `La clase aún no ha sido iniciada por el anfitrión en Zoom. Espera unos segundos a que se abra la sala e intenta de nuevo.${suffix}`;
  }
  if (String(code) === "3004" || low.includes("passcode")) {
    return `Código de acceso (passcode) incorrecto para esta reunión.${suffix}`;
  }
  if (String(code) === "4004" || low.includes("meeting ended")) {
    return `La reunión ya finalizó o fue cerrada en Zoom.${suffix}`;
  }
  return rawReason
    ? `No se pudo conectar a Zoom: ${rawReason}${code ? ` (código ${code})` : ""}.`
    : `No se pudo unir a la reunión de Zoom${code ? ` (código ${code})` : ""}.`;
}

function loadCssOnce(href: string): Promise<void> {
  return new Promise((resolve) => {
    const safeSel = typeof CSS !== "undefined" && CSS.escape ? `link[href="${CSS.escape(href)}"]` : `link[href="${href}"]`;
    const existing = document.querySelector<HTMLLinkElement>(safeSel);
    if (existing) {
      resolve();
      return;
    }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.crossOrigin = "anonymous";
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.appendChild(link);
  });
}

function loadScriptSequential(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const safeSel =
      typeof CSS !== "undefined" && CSS.escape ? `script[data-zoom-cv="${CSS.escape(src)}"]` : `script[data-zoom-cv="${src}"]`;
    const existing = document.querySelector<HTMLScriptElement>(safeSel);
    if (existing?.dataset.loaded === "1") {
      resolve();
      return;
    }
    if (existing) existing.remove();
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.crossOrigin = "anonymous";
    s.dataset.zoomCv = src;
    s.onload = () => {
      s.dataset.loaded = "1";
      resolve();
    };
    s.onerror = () => {
      s.remove();
      reject(new Error(`No se pudo descargar ${src}`));
    };
    document.body.appendChild(s);
  });
}

function renderStatusShell(
  host: HTMLElement,
  opts: { title: string; subtitle: string; isError?: boolean; joinUrl?: string | null; onRetry?: () => void; backHref?: string; backLabel?: string }
) {
  const zmRoot = document.getElementById("zmmtg-root");
  if (zmRoot) zmRoot.style.display = "none";
  document.body.style.margin = "0";
  document.body.style.background = "#020617";
  host.style.display = "";
  host.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.style.cssText =
    "min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(24px,env(safe-area-inset-top)) max(24px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(24px,env(safe-area-inset-left));background:#020617;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;text-align:center;gap:14px;";

  const badge = document.createElement("div");
  badge.style.cssText = `font-size:12px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:6px 12px;border-radius:999px;background:${
    opts.isError ? "rgba(244,63,94,.16)" : "rgba(0,185,211,.18)"
  };color:${opts.isError ? "#fda4af" : "#67e8f9"};`;
  badge.textContent = opts.isError ? "No se pudo conectar" : "CAYCES HUB · Sala en vivo";
  wrap.appendChild(badge);

  const h1 = document.createElement("h1");
  h1.style.cssText = "margin:0;font-size:20px;font-weight:900;max-width:520px;";
  h1.textContent = opts.title;
  wrap.appendChild(h1);

  const p = document.createElement("p");
  p.style.cssText = "margin:0;font-size:14px;line-height:1.5;color:#cbd5e1;max-width:520px;";
  p.textContent = opts.subtitle;
  wrap.appendChild(p);

  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:8px;";

  if (opts.onRetry) {
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.textContent = "Reintentar conexión";
    retryBtn.style.cssText =
      "cursor:pointer;border:0;border-radius:12px;padding:10px 18px;font-size:13px;font-weight:800;background:#0a8fa8;color:#fff;";
    retryBtn.onclick = opts.onRetry;
    actions.appendChild(retryBtn);
  }

  if (opts.joinUrl && /^https?:\/\//i.test(opts.joinUrl)) {
    const ext = document.createElement("a");
    ext.href = opts.joinUrl;
    ext.target = "_blank";
    ext.rel = "noopener noreferrer";
    ext.textContent = "Abrir en app externa de Zoom";
    ext.style.cssText =
      "text-decoration:none;border-radius:12px;padding:10px 18px;font-size:13px;font-weight:800;background:#1e293b;color:#f8fafc;border:1px solid #334155;";
    actions.appendChild(ext);
  }

  const back = document.createElement("a");
  back.href = opts.backHref || "/?tab=en-vivo";
  back.textContent = opts.backLabel || "Volver a Clases en vivo";
  back.style.cssText =
    "text-decoration:none;border-radius:12px;padding:10px 18px;font-size:13px;font-weight:700;background:transparent;color:#94a3b8;border:1px solid #334155;";
  actions.appendChild(back);

  wrap.appendChild(actions);
  host.appendChild(wrap);
}

export async function mountZoomClientRoom(rootEl: HTMLElement): Promise<void> {
  const qs = new URLSearchParams(window.location.search);
  const sessionId = (qs.get("sessionId") || "").trim();
  const sessionTitle = (qs.get("title") || "Clase en vivo").trim();
  let token: string | null = null;
  try {
    token = localStorage.getItem("aula_token");
  } catch {
    token = null;
  }

  if (!token || !sessionId) {
    window.location.replace("/?tab=en-vivo");
    return;
  }

  const start = async () => {
    renderStatusShell(rootEl, {
      title: sessionTitle,
      subtitle: "Preparando sala completa de Zoom (audio, video y chat integrado)…",
    });

    try {
      const res = await liveApi.liveSdkSignature(token!, sessionId);
      if (!res.sdkConfigured || !res.signature || !res.sdkKey || !res.meetingNumber) {
        renderStatusShell(rootEl, {
          title: sessionTitle,
          subtitle:
            res.message || "Faltan las credenciales ZOOM_SDK_KEY y ZOOM_SDK_SECRET en el servidor para abrir el visor web.",
          isError: true,
          joinUrl: res.joinUrl || null,
          onRetry: () => void start(),
        });
        return;
      }

      const ver = resolveZoomVersion(res.sdkScriptUrl);
      const clientJsUrl = toClientViewScriptUrl(res.sdkScriptUrl, ver);
      await loadCssOnce(`https://source.zoom.us/${ver}/ui/zoom-meetingsdk.css`);

      const vendorScripts = [
        `https://source.zoom.us/${ver}/lib/vendor/react.min.js`,
        `https://source.zoom.us/${ver}/lib/vendor/react-dom.min.js`,
        `https://source.zoom.us/${ver}/lib/vendor/redux.min.js`,
        `https://source.zoom.us/${ver}/lib/vendor/redux-thunk.min.js`,
        `https://source.zoom.us/${ver}/lib/vendor/react-redux.min.js`,
        `https://source.zoom.us/${ver}/lib/vendor/lodash.min.js`,
        clientJsUrl,
      ];
      for (const src of vendorScripts) {
        await loadScriptSequential(src);
      }

      const ZoomMtg = window.ZoomMtg || window["@zoom/meetingsdk"]?.ZoomMtg;
      if (!ZoomMtg) {
        throw new Error("El SDK web de Zoom no se inicializó correctamente.");
      }

      ZoomMtg.setZoomJSLib(`https://source.zoom.us/${ver}/lib`, "/av");
      ZoomMtg.preLoadWasm();
      ZoomMtg.prepareWebSDK();
      try {
        ZoomMtg.i18n?.load?.("es-ES");
        ZoomMtg.i18n?.reload?.("es-ES");
      } catch {
        /* fallback al idioma por defecto del SDK */
      }

      const leaveUrl = `${window.location.origin}/?tab=en-vivo`;
      ZoomMtg.init({
        leaveUrl,
        isSupportAV: true,
        isSupportChat: true,
        disableInvite: true,
        patchJsMedia: true,
        isShowJoiningErrorDialog: false,
        success: () => {
          ZoomMtg.join({
            signature: res.signature,
            sdkKey: res.sdkKey,
            meetingNumber: res.meetingNumber,
            passWord: res.password || "",
            userName:
              res.userName || (res.canHost ? "Administrador CAYCES" : res.userRole === "tutor" ? "Tutor CAYCES" : "Estudiante CAYCES"),
            userEmail: res.userEmail || "",
            success: () => {
              rootEl.style.display = "none";
            },
            error: (err: any) => {
              const zmRoot = document.getElementById("zmmtg-root");
              if (zmRoot) zmRoot.style.display = "none";
              rootEl.style.display = "";
              renderStatusShell(rootEl, {
                title: sessionTitle,
                subtitle: explainZoomError(err, Boolean(res.canHost)),
                isError: true,
                joinUrl: res.joinUrl || null,
                onRetry: () => window.location.reload(),
              });
            },
          });
        },
        error: (err: any) => {
          const zmRoot = document.getElementById("zmmtg-root");
          if (zmRoot) zmRoot.style.display = "none";
          rootEl.style.display = "";
          renderStatusShell(rootEl, {
            title: sessionTitle,
            subtitle: explainZoomError(err, Boolean(res.canHost)),
            isError: true,
            joinUrl: res.joinUrl || null,
            onRetry: () => window.location.reload(),
          });
        },
      });
    } catch (err: any) {
      const authExpired = err?.status === 401 || err?.code === "ACCESS_EXPIRED";
      if (authExpired) {
        try {
          localStorage.removeItem("aula_token");
        } catch {
          /* ignore */
        }
      }
      renderStatusShell(rootEl, {
        title: sessionTitle,
        subtitle: authExpired
          ? "Tu sesión expiró. Inicia sesión nuevamente en CAYCES HUB para unirte a la clase."
          : explainZoomError(err),
        isError: true,
        onRetry: authExpired ? undefined : () => void start(),
        backHref: authExpired ? "/" : "/?tab=en-vivo",
        backLabel: authExpired ? "Iniciar sesión" : "Volver a Clases en vivo",
      });
    }
  };

  void start();
}
