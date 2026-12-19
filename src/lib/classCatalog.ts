export const CLASS_THEMATIC_AREAS = [
  "Salud Pública",
  "Gestión de Servicios de Salud",
  "Cuidado Integral de la Salud",
  "Ética e Interculturalidad",
  "Investigación",
] as const;

export type ClassThematicArea = (typeof CLASS_THEMATIC_AREAS)[number];

const AREA_ALIASES: Record<string, ClassThematicArea> = {
  "salud publica": "Salud Pública",
  "gestion de servicios": "Gestión de Servicios de Salud",
  "gestion de servicios de salud": "Gestión de Servicios de Salud",
  "cuidado y prevencion de la salud": "Cuidado Integral de la Salud",
  "cuidado integral de la salud": "Cuidado Integral de la Salud",
  "etica e interculturalidad": "Ética e Interculturalidad",
  investigacion: "Investigación",
};

function comparable(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function normalizeClassThematicArea(value?: string | null): ClassThematicArea | null {
  if (!value) return null;
  return AREA_ALIASES[comparable(value)] || null;
}

export function extractYouTubeVideoId(value?: string | null): string | null {
  if (!value) return null;
  const input = value.trim();
  if (/^[\w-]{11}$/.test(input)) return input;

  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");
    if (host === "youtu.be") return url.pathname.split("/").filter(Boolean)[0] || null;
    if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const fromQuery = url.searchParams.get("v");
      if (fromQuery && /^[\w-]{11}$/.test(fromQuery)) return fromQuery;
      const parts = url.pathname.split("/").filter(Boolean);
      const markerIndex = parts.findIndex((part) => ["embed", "shorts", "live", "v"].includes(part));
      if (markerIndex >= 0 && /^[\w-]{11}$/.test(parts[markerIndex + 1] || "")) return parts[markerIndex + 1];
    }
  } catch {
    // Continúa con el patrón tolerante para enlaces pegados sin formato completo.
  }

  const match = input.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|live\/|v\/|watch\?(?:.*&)?v=))([\w-]{11})/i);
  return match?.[1] || null;
}

export function getYouTubeThumbnailUrl(value?: string | null): string | null {
  const videoId = extractYouTubeVideoId(value);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

export function extractGoogleDriveFileId(value?: string | null): string | null {
  if (!value) return null;
  const input = value.trim();
  const pathMatch = input.match(/(?:drive|docs)\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (pathMatch?.[1]) return pathMatch[1];
  const queryMatch = input.match(/(?:drive|docs)\.google\.com\/(?:open|uc|thumbnail)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i);
  if (queryMatch?.[1]) return queryMatch[1];
  return null;
}

export function getGoogleDriveThumbnailUrl(value?: string | null): string | null {
  const fileId = extractGoogleDriveFileId(value);
  return fileId ? `https://drive.google.com/thumbnail?id=${fileId}&sz=w1280` : null;
}

export function getGoogleDriveFallbackThumbnailUrl(value?: string | null): string | null {
  const fileId = extractGoogleDriveFileId(value);
  return fileId ? `https://lh3.googleusercontent.com/d/${fileId}=w1280` : null;
}

export function getVideoThumbnailUrl(value?: string | null, customPoster?: string | null): string | null {
  if (customPoster && customPoster.trim()) return customPoster.trim();
  return getYouTubeThumbnailUrl(value) || getGoogleDriveThumbnailUrl(value) || null;
}

export function normalizeTeacherName(value?: string | null): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(mg|dr|dra|lic|qf|q|f|cd|mc|ing|esp|obst|enf|msc|phd)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findMatchingTeacherPhoto(
  lecturer?: string | null,
  teachers?: Array<{ name?: string; specialty?: string; avatarUrl?: string; avatar_url?: string }>,
  existingPhoto?: string | null,
): string | undefined {
  if (existingPhoto && existingPhoto.trim()) return existingPhoto.trim();
  if (!Array.isArray(teachers) || teachers.length === 0) return undefined;

  const withPhotos = teachers
    .map((t) => ({
      name: String(t?.name || ""),
      norm: normalizeTeacherName(t?.name),
      photo: String(t?.avatarUrl || t?.avatar_url || "").trim(),
    }))
    .filter((t) => t.photo.length > 0);

  if (withPhotos.length === 0) return undefined;

  const targetNorm = normalizeTeacherName(lecturer);
  if (!targetNorm) {
    return withPhotos.length === 1 ? withPhotos[0].photo : undefined;
  }

  // 1. Exact normalized match
  const exact = withPhotos.find((t) => t.norm === targetNorm);
  if (exact) return exact.photo;

  // 2. Substring or token match
  const targetTokens = targetNorm.split(" ").filter((w) => w.length >= 2);
  let bestMatch: { photo: string; score: number } | null = null;
  for (const t of withPhotos) {
    const tTokens = t.norm.split(" ").filter((w) => w.length >= 2);
    const shared = targetTokens.filter((w) => tTokens.includes(w)).length;
    if (shared > 0 && (!bestMatch || shared > bestMatch.score)) {
      bestMatch = { photo: t.photo, score: shared };
    }
  }
  if (bestMatch && (bestMatch.score >= 2 || (bestMatch.score >= 1 && withPhotos.length === 1))) {
    return bestMatch.photo;
  }

  // 3. Fallback if there is only one active teacher with photo in the system
  if (withPhotos.length === 1) {
    return withPhotos[0].photo;
  }

  return undefined;
}

export function getRestrictedYouTubeEmbedUrl(value?: string | null): string | null {
  const videoId = extractYouTubeVideoId(value);
  if (!videoId) return null;
  const params = new URLSearchParams({
    autoplay: "1",
    controls: "1",
    disablekb: "1",
    fs: "1",
    iv_load_policy: "3",
    modestbranding: "1",
    playsinline: "1",
    rel: "0",
  });
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}
