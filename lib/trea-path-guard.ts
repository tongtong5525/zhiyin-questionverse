const retiredEpochScenes = new Set([
  "scene-1-time.html",
  "scene-2-voices.html",
  "scene-3-archive.html",
  "scene-4-blank.html",
]);

const legacyRoots = new Set([
  "/trea/epoch-echo",
  "/trea-runtime/epoch-echo",
]);

function decodePathRepeatedly(value: string) {
  let decoded = value;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch {
      return null;
    }
  }
  return decoded;
}

function normalizeSegments(value: string) {
  const segments: string[] = [];
  for (const segment of value.replaceAll("\\", "/").split("/")) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  return segments;
}

export function normalizeTreaPath(rawPath: string) {
  const decoded = decodePathRepeatedly(rawPath);
  if (decoded === null) return null;

  const segments = normalizeSegments(decoded);
  return `/${segments.join("/")}`.toLocaleLowerCase("en-US");
}

export function isRetiredEpochRuntimePath(rawPath: string) {
  const normalized = normalizeTreaPath(rawPath);
  if (!normalized) return true;

  for (const root of legacyRoots) {
    if (!normalized.startsWith(`${root}/`)) continue;
    const relative = normalized.slice(root.length + 1).split("/");
    if (relative.length > 0 && retiredEpochScenes.has(relative[0])) {
      return true;
    }
  }
  return false;
}

export function isForbiddenTraeAliasPath(rawPath: string) {
  const normalized = normalizeTreaPath(rawPath);
  if (!normalized) return true;
  return normalized === "/trae" || normalized.startsWith("/trae/");
}
