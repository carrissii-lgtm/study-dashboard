'use strict';
const assert = require('node:assert');
const { test } = require('node:test');
const { checkSpelling, applyFinding } = require('./spellCheck');

test('stale findings cannot overwrite newer edits', async () => {
  const text = 'I recieved the rubric';
  const [f] = await checkSpelling({ text, draftRevision: 1 });
  assert.strictEqual(applyFinding(f, 'received', text, 1), 'I received the rubric');
  assert.strictEqual(applyFinding(f, 'received', text, 2), null);
  assert.strictEqual(applyFinding(f, 'received', 'I got the rubric', 1), null);
});
const { calculateGradeProjection } = require('./gradeCalculator');

test('flags recieved at the right offsets and suggests received', async () => {
  const text = 'I recieved the rubric';
  const f = await checkSpelling({ text, draftRevision: 3, ignoredWords: [] });
  assert.strictEqual(f.length, 1);
  assert.strictEqual(f[0].word, 'recieved');
  assert.strictEqual(text.slice(f[0].start, f[0].end), 'recieved');
  assert.strictEqual(f[0].start, 2);
  assert.strictEqual(f[0].draftRevision, 3);
  assert.ok(f[0].suggestions.includes('received'));
  assert.ok(f[0].suggestions.length <= 3);
});

test('ignored words (case-insensitive) are not flagged', async () => {
  const f = await checkSpelling({ text: 'Dr. Zaleski and zaleski agree', draftRevision: 1, ignoredWords: ['ZALESKI'] });
  assert.deepStrictEqual(f, []);
});

test('skips URLs and emails; blank text returns []', async () => {
  const f = await checkSpelling({ text: 'See https://exmple.zzq/pagee or mail jsmitth@exmple.zzq', draftRevision: 1 });
  assert.deepStrictEqual(f, []);
  assert.deepStrictEqual(await checkSpelling({ text: '   ', draftRevision: 1 }), []);
  assert.deepStrictEqual(await checkSpelling({ text: '', draftRevision: 1 }), []);
});

test('preserves capitalization in suggestions', async () => {
  const f = await checkSpelling({ text: 'Recieved it. RECIEVED it.', draftRevision: 1 });
  assert.strictEqual(f[0].suggestions[0], 'Received');
  assert.strictEqual(f[1].suggestions[0], 'RECEIVED');
});

test('grade: all unset projects 210/210; not_done lesson gives 165/210, 45 deducted', () => {
  const base = [
    { id: 'disc', week: 1, pointsPossible: 40, status: null },
    { id: 'exam', week: 1, pointsPossible: 125 },
    { id: 'lesson', week: 1, pointsPossible: 45 },
  ];
  let r = calculateGradeProjection(base);
  assert.strictEqual(r.course.projectedPoints, 210);
  assert.strictEqual(r.course.knownPossible, 210);
  assert.strictEqual(r.course.deductedPoints, 0);
  assert.strictEqual(Object.keys(r.weeks).length, 5);
  base[2].status = 'not_done';
  r = calculateGradeProjection(base);
  assert.strictEqual(r.course.projectedPoints, 165);
  assert.strictEqual(r.course.deductedPoints, 45);
  assert.strictEqual(r.weeks[1].projectedPoints, 165);
});

test('grade: unknown points listed as missing, excluded; zero denominator gives no percentage', () => {
  const r = calculateGradeProjection([
    { id: 'reply', week: 2, pointsPossible: null, status: 'done' },
    { id: 'post', week: 3, pointsPossible: 10 },
  ]);
  assert.deepStrictEqual(r.weeks[2].missingAssignmentIds, ['reply']);
  assert.deepStrictEqual(r.course.missingAssignmentIds, ['reply']);
  assert.strictEqual(r.weeks[2].projectedPercentage, null);
  assert.strictEqual(r.weeks[1].projectedPercentage, null);
  assert.strictEqual(r.course.projectedPercentage, 100);
});
