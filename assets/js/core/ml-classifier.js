/**
 * Lightweight client-side landmark prototype / kNN-cosine classifier.
 * Zero external ML dependencies; runs in <0.2ms per frame on 21 3D landmarks.
 * Supports user-recorded calibration samples persisted in localStorage.
 */

const CUSTOM_SAMPLES_KEY = "lexis-ai-custom-samples-v1";

function dist3d(a, b) {
  return Math.hypot(
    (a.x || 0) - (b.x || 0),
    (a.y || 0) - (b.y || 0),
    (a.z || 0) - (b.z || 0)
  );
}

/**
 * Extracts a scale-, translation-, and handedness-invariant 63-float vector
 * from 21 hand landmarks.
 */
export function normalizeLandmarksVector(lms, isLeftHand = false) {
  if (!lms || lms.length < 21) {
    return null;
  }

  const wrist = lms[0];
  const palmSize = Math.max(dist3d(wrist, lms[9]), 1e-4);
  const mirrorSign = isLeftHand ? -1 : 1;
  const vec = new Float32Array(63);

  for (let i = 0; i < 21; i++) {
    const p = lms[i];
    vec[i * 3] = ((p.x - wrist.x) * mirrorSign) / palmSize;
    vec[i * 3 + 1] = (p.y - wrist.y) / palmSize;
    vec[i * 3 + 2] = ((p.z || 0) - (wrist.z || 0)) / palmSize;
  }

  return vec;
}

function cosineSimilarity(a, b) {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 1e-8 ? dot / denom : 0;
}

function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export function createMLClassifier(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  /** @type {Array<{label: string, lang: string, mode: string, vector: number[], ts: number}>} */
  let samples = [];
  let centroids = new Map();

  function rebuildCentroids() {
    centroids = new Map();
    const groups = new Map();

    for (const s of samples) {
      const key = `${s.lang}:${s.mode}:${s.label}`;
      if (!groups.has(key)) {
        groups.set(key, { label: s.label, lang: s.lang, mode: s.mode, items: [] });
      }
      groups.get(key).items.push(s.vector);
    }

    for (const [key, group] of groups.entries()) {
      const mean = new Float32Array(63);
      for (const vec of group.items) {
        for (let i = 0; i < 63; i++) {
          mean[i] += vec[i];
        }
      }
      const n = group.items.length;
      for (let i = 0; i < 63; i++) {
        mean[i] /= n;
      }
      centroids.set(key, {
        label: group.label,
        lang: group.lang,
        mode: group.mode,
        count: n,
        mean,
        vectors: group.items
      });
    }
  }

  function load() {
    if (!storage) return;
    try {
      const raw = storage.getItem(CUSTOM_SAMPLES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          samples = parsed.filter(
            (s) => s && typeof s.label === "string" && Array.isArray(s.vector) && s.vector.length === 63
          );
          rebuildCentroids();
        }
      }
    } catch {
      samples = [];
      centroids.clear();
    }
  }

  function persist() {
    if (!storage) return;
    try {
      storage.setItem(CUSTOM_SAMPLES_KEY, JSON.stringify(samples));
    } catch {
      // Ignore storage quota errors
    }
  }

  function addSample(label, lms, { lang = "libras", mode = "alphabet", isLeftHand = false } = {}) {
    const vec = normalizeLandmarksVector(lms, isLeftHand);
    if (!vec || !label) return false;

    samples.push({
      label: String(label).toUpperCase(),
      lang,
      mode,
      vector: Array.from(vec, (n) => Math.round(n * 10000) / 10000),
      ts: Date.now()
    });
    rebuildCentroids();
    persist();
    return true;
  }

  function predict(lms, { lang = "libras", mode = "alphabet", isLeftHand = false } = {}) {
    if (centroids.size === 0) return [];
    const vec = normalizeLandmarksVector(lms, isLeftHand);
    if (!vec) return [];

    const scored = [];
    for (const entry of centroids.values()) {
      if (entry.lang !== lang || entry.mode !== mode) continue;

      const cos = cosineSimilarity(vec, entry.mean);
      const dist = euclideanDistance(vec, entry.mean);

      // Also check closest individual sample (1-NN boost for multi-angle captures)
      let bestSampleDist = dist;
      for (const sv of entry.vectors) {
        const d = euclideanDistance(vec, sv);
        if (d < bestSampleDist) bestSampleDist = d;
      }

      const rbf = Math.exp(-(bestSampleDist * bestSampleDist) / 4.5);
      const cosNorm = Math.max(0, (cos + 1) / 2);
      const conf = Math.min(0.98, 0.55 * rbf + 0.45 * cosNorm);

      if (conf >= 0.52) {
        scored.push({ letter: entry.label, conf, source: "ml" });
      }
    }

    scored.sort((a, b) => b.conf - a.conf);
    return scored.slice(0, 5);
  }

  function getStats() {
    const byLabel = {};
    for (const s of samples) {
      byLabel[s.label] = (byLabel[s.label] || 0) + 1;
    }
    return {
      totalSamples: samples.length,
      classes: Object.keys(byLabel).length,
      byLabel
    };
  }

  function exportJSON() {
    return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), samples }, null, 2);
  }

  function importJSON(raw) {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const list = Array.isArray(parsed) ? parsed : parsed?.samples;
    if (!Array.isArray(list)) {
      throw new Error("Invalid dataset format");
    }
    const valid = list.filter(
      (s) => s && typeof s.label === "string" && Array.isArray(s.vector) && s.vector.length === 63
    );
    samples = [...samples, ...valid];
    rebuildCentroids();
    persist();
    return valid.length;
  }

  function clearSamples() {
    samples = [];
    centroids.clear();
    persist();
  }

  load();

  return {
    addSample,
    predict,
    getStats,
    exportJSON,
    importJSON,
    clearSamples,
    hasSamples: () => samples.length > 0
  };
}
