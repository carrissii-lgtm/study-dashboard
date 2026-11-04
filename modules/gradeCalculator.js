'use strict';

const WEEKS = [1, 2, 3, 4, 5];

function emptySummary() {
  return {
    knownPossible: 0,
    projectedPoints: 0,
    deductedPoints: 0,
    projectedPercentage: null,
    missingAssignmentIds: [],
  };
}

function finalizePercentage(summary) {
  summary.projectedPercentage =
    summary.knownPossible > 0
      ? (summary.projectedPoints / summary.knownPossible) * 100
      : null;
  return summary;
}

/**
 * calculateGradeProjection(assignments)
 * Each assignment: { id, week (1-5), pointsPossible: number|null, status?: 'done'|'not_done' }
 * Returns { weeks: { 1: Summary, ..., 5: Summary }, course: Summary }
 * where Summary = { knownPossible, projectedPoints, deductedPoints, projectedPercentage, missingAssignmentIds }
 */
function calculateGradeProjection(assignments) {
  const weeks = {};
  for (const w of WEEKS) weeks[w] = emptySummary();
  const course = emptySummary();

  for (const a of assignments || []) {
    const weekSummary = weeks[a.week];
    if (!weekSummary) continue; // ignore records outside weeks 1-5

    if (a.pointsPossible === null || a.pointsPossible === undefined) {
      weekSummary.missingAssignmentIds.push(a.id);
      course.missingAssignmentIds.push(a.id);
      continue; // excluded from both sides of the calculation
    }

    const possible = a.pointsPossible;
    // 'done' and unset both count as full points; 'not_done' counts as zero.
    const earned = a.status === 'not_done' ? 0 : possible;

    weekSummary.knownPossible += possible;
    weekSummary.projectedPoints += earned;
    weekSummary.deductedPoints += possible - earned;

    course.knownPossible += possible;
    course.projectedPoints += earned;
    course.deductedPoints += possible - earned;
  }

  for (const w of WEEKS) finalizePercentage(weeks[w]);
  finalizePercentage(course);

  return { weeks, course };
}

module.exports = { calculateGradeProjection };
