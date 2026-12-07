import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { I18N } from "../assets/js/data/i18n.js";

test("All 6 locales share complete key parity and include dynamic {seconds} placeholders", () => {
  const baseKeys = Object.keys(I18N.en);
  const locales = ["pt-BR", "en", "pt-PT", "ur", "zh-CN", "ja"];

  for (const loc of locales) {
    assert.ok(I18N[loc], `Locale ${loc} missing`);
    for (const key of baseKeys) {
      assert.ok(
        typeof I18N[loc][key] === "string" && I18N[loc][key].length > 0,
        `Missing translation key "${key}" in locale "${loc}"`
      );
    }
    assert.ok(I18N[loc].cameraCardSubtitle.includes("{seconds}"), `Missing {seconds} in ${loc}.cameraCardSubtitle`);
    assert.ok(I18N[loc].inst3.includes("{seconds}"), `Missing {seconds} in ${loc}.inst3`);
  }
});

test("Every element ID referenced in ui.js exists in index.html", () => {
  const html = fs.readFileSync(path.resolve("index.html"), "utf8");
  const uiSrc = fs.readFileSync(path.resolve("assets/js/core/ui.js"), "utf8");
  const matches = [...uiSrc.matchAll(/byId\("([^"]+)"\)/g)].map((m) => m[1]);

  assert.ok(matches.length > 50, "Expected at least 50 UI element refs");

  for (const id of matches) {
    assert.ok(
      html.includes(`id="${id}"`),
      `DOM element id="${id}" referenced in ui.js is missing from index.html`
    );
  }
});

test("manifest.json icons all exist on disk", () => {
  const manifest = JSON.parse(fs.readFileSync(path.resolve("manifest.json"), "utf8"));
  for (const icon of manifest.icons) {
    const filePath = path.resolve(icon.src.replace(/^\.\//, ""));
    assert.ok(fs.existsSync(filePath), `Manifest icon missing on disk: ${icon.src}`);
  }
});

test("PT-BR user-facing copy avoids developer jargon and unnatural calques", () => {
  const ptValues = Object.values(I18N["pt-BR"]).join("\n");
  const forbidden = ["fallback", "auto-adicionar", "Balanceado", "(TTS)", "dataset", "Pulso da Sessão", ">=", "—"];
  for (const term of forbidden) {
    assert.ok(
      !ptValues.includes(term),
      `Unnatural/jargon term "${term}" still present in pt-BR i18n copy`
    );
  }
});
