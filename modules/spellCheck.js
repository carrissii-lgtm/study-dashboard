'use strict';

const nspell = require('nspell');

// Lazily loaded + cached so repeated calls don't reload the dictionary.
let spellerPromise = null;
function loadSpeller() {
  if (!spellerPromise) {
    spellerPromise = import('dictionary-en').then((m) => nspell(m.default));
  }
  return spellerPromise;
}

const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi;
const EMAIL_RE = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/gi;
const WORD_RE = /[A-Za-z]+(?:'[A-Za-z]+)*/g;

function findSkipSpans(text) {
  const spans = [];
  for (const re of [URL_RE, EMAIL_RE]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      spans.push([m.index, m.index + m[0].length]);
    }
  }
  return spans;
}

function overlapsAny(start, end, spans) {
  return spans.some(([s, e]) => start < e && end > s);
}

function matchCase(original, suggestion) {
  if (/^[A-Z]+$/.test(original) && original.length > 1) {
    return suggestion.toUpperCase();
  }
  if (/^[A-Z][a-z]*$/.test(original)) {
    return suggestion.charAt(0).toUpperCase() + suggestion.slice(1);
  }
  return suggestion;
}

/**
 * checkSpelling({ text, draftRevision, ignoredWords })
 * Returns a Promise<Array<Finding>>. Finding:
 *   { draftRevision, word, start, end, explanation, suggestions }
 * start/end are JS string offsets into `text`.
 */
async function checkSpelling({ text, draftRevision, ignoredWords = [] }) {
  if (!text || !text.trim()) {
    return [];
  }

  const ignored = new Set(ignoredWords.map((w) => String(w).toLowerCase()));
  const skipSpans = findSkipSpans(text);
  const speller = await loadSpeller();

  const findings = [];
  WORD_RE.lastIndex = 0;
  let match;
  while ((match = WORD_RE.exec(text))) {
    const word = match[0];
    const start = match.index;
    const end = start + word.length;

    if (overlapsAny(start, end, skipSpans)) continue;
    if (ignored.has(word.toLowerCase())) continue;

    const correctAsIs = speller.correct(word);
    const correctLower = correctAsIs ? true : speller.correct(word.toLowerCase());
    if (correctAsIs || correctLower) continue;

    const rawSuggestions = speller.suggest(word).slice(0, 3);
    const suggestions = rawSuggestions.map((s) => matchCase(word, s));

    findings.push({
      draftRevision,
      word,
      start,
      end,
      explanation: `"${word}" was not found in the dictionary.`,
      suggestions,
    });
  }

  return findings;
}

/**
 * Returns the new text if the finding still matches the current draft, else null.
 * Writing owns the decision and undo; this only guards against stale findings.
 */
function applyFinding(finding, replacement, currentText, currentRevision) {
  if (finding.draftRevision !== currentRevision) return null;
  if (currentText.slice(finding.start, finding.end) !== finding.word) return null;
  return currentText.slice(0, finding.start) + replacement + currentText.slice(finding.end);
}

module.exports = { checkSpelling, applyFinding };
