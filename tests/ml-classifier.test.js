import test from "node:test";
import assert from "node:assert/strict";
import { createMLClassifier, normalizeLandmarksVector } from "../assets/js/core/ml-classifier.js";

function fakeLandmarks(seed = 0, scale = 1, offset = 0) {
  return Array.from({ length: 21 }, (_, i) => ({
    x: offset + (Math.sin(i + seed) * 0.1 + i * 0.01) * scale,
    y: offset + (Math.cos(i + seed) * 0.1 - i * 0.015) * scale,
    z: ((i % 3) * 0.01) * scale
  }));
}

test("normalizeLandmarksVector is invariant to translation and scale", () => {
  const v1 = normalizeLandmarksVector(fakeLandmarks(1, 1.0, 0.2), false);
  const v2 = normalizeLandmarksVector(fakeLandmarks(1, 2.5, 0.7), false);
  assert.equal(v1.length, 63);
  for (let i = 0; i < 63; i++) {
    assert.ok(Math.abs(v1[i] - v2[i]) < 1e-4, `Mismatch at index ${i}: ${v1[i]} vs ${v2[i]}`);
  }
});

test("ML classifier learns custom samples, predicts accurately, and exports/imports JSON", () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v)
  };

  const ml = createMLClassifier(mockStorage);
  ml.addSample("A", fakeLandmarks(1.0), { lang: "libras", mode: "alphabet" });
  ml.addSample("S", fakeLandmarks(4.0), { lang: "libras", mode: "alphabet" });

  const pred = ml.predict(fakeLandmarks(1.02, 1.8, 0.4), { lang: "libras", mode: "alphabet" });
  assert.equal(pred[0].letter, "A");
  assert.ok(pred[0].conf > 0.85);

  const exported = ml.exportJSON();
  ml.clearSamples();
  assert.equal(ml.getStats().totalSamples, 0);

  const count = ml.importJSON(exported);
  assert.equal(count, 2);
  assert.equal(ml.getStats().classes, 2);
});
