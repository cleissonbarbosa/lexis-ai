import test from "node:test";
import assert from "node:assert/strict";
import { suggestWords, applyWordSuggestion } from "../assets/js/data/pt-dictionary.js";

test("Portuguese prefix autocomplete returns relevant words", () => {
  const res = suggestWords("OBRIG", "pt-BR", 5);
  assert.ok(res.includes("OBRIGADO"));
  assert.ok(res.includes("OBRIGADA"));
});

test("Accent restoration suggests ÁGUA for AGUA", () => {
  const res = suggestWords("AGUA", "pt-BR", 5);
  assert.equal(res[0], "ÁGUA");
});

test("Fuzzy Levenshtein-1 correction suggests CASA for CSAA/CASS", () => {
  const res = suggestWords("CASS", "pt-BR", 5);
  assert.ok(res.includes("CASA"));
});

test("English dictionary works for ASL / en locale", () => {
  const res = suggestWords("THAN", "en", 5);
  assert.ok(res.includes("THANK"));
  assert.ok(res.includes("THANKS"));
});

test("applyWordSuggestion replaces trailing partial word cleanly", () => {
  assert.equal(applyWordSuggestion("BOM D", "DIA"), "BOM DIA ");
  assert.equal(applyWordSuggestion("OBRI", "OBRIGADO"), "OBRIGADO ");
});

test("Autocomplete ignores words finalized with punctuation", () => {
  assert.deepEqual(suggestWords("OLÁ, TUDO BEM?", "pt-BR", 5), []);
  assert.deepEqual(suggestWords("OBRIGADO!", "pt-BR", 5), []);
});
