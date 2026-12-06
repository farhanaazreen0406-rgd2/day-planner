/**
 * FlowDay Smart Scheduling & Conflict Engine
 * - O(n log n) Sweep-Line Interval Conflict Detection
 * - Eisenhower Priority + Chronotype Energy-Aware Auto-Scheduler
 * - Dynamic Day Re-Balancer & Smart Tomorrow Rollover
 */

const PRIORITY_WEIGHT = {
  urgent_important: 100,
  important: 75,
  urgent: 55,
  low: 30,
};

function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

function minutesToTime(totalMins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function roundUpToStep(mins, step = 15) {
  return Math.ceil(mins / step) * step;
}

/**
 * Sweep-line O(n log n) conflict detector.
 * Back-to-back tasks (e.g. 09:00-10:00 and 10:00-11:00) do NOT conflict.
 */
function detectConflicts(tasks) {
  const intervals = tasks
    .filter((t) => t.scheduled_start && t.scheduled_end && t.status !== 'rolled_over')
    .map((t) => {
      const start = timeToMinutes(t.scheduled_start);
      const end = timeToMinutes(t.scheduled_end);
      return { task: t, start, end };
    })
    .filter((iv) => iv.start !== null && iv.end !== null && iv.end > iv.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const conflictIds = new Set();
  const pairs = [];

  for (let i = 0; i < intervals.length; i++) {
    for (let j = i + 1; j < intervals.length; j++) {
      if (intervals[j].start >= intervals[i].end) {
        break; // Sweep-line early exit: subsequent intervals start even later
      }
      const overlapMins = Math.min(intervals[i].end, intervals[j].end) - intervals[j].start;
      if (overlapMins > 0) {
        conflictIds.add(intervals[i].task.id);
        conflictIds.add(intervals[j].task.id);
        pairs.push({
          taskAId: intervals[i].task.id,
          taskATitle: intervals[i].task.title,
          taskBId: intervals[j].task.id,
          taskBTitle: intervals[j].task.title,
          overlapMins,
        });
      }
    }
  }

  return {
    hasConflicts: pairs.length > 0,
    conflictTaskIds: Array.from(conflictIds),
    pairs,
  };
}

function checkCandidateSlot(existingTasks, candidateStart, candidateEnd, excludeTaskId = null) {
  const cStart = timeToMinutes(candidateStart);
  const cEnd = timeToMinutes(candidateEnd);
  if (cStart === null || cEnd === null || cEnd <= cStart) {
    return { valid: false, conflicts: [], reason: 'End time must be after start time' };
  }

  const conflicts = [];
  for (const t of existingTasks) {
    if (excludeTaskId && Number(t.id) === Number(excludeTaskId)) continue;
    if (!t.scheduled_start || !t.scheduled_end || t.status === 'rolled_over') continue;

    const s = timeToMinutes(t.scheduled_start);
    const e = timeToMinutes(t.scheduled_end);
    if (s === null || e === null) continue;

    const overlap = Math.min(cEnd, e) - Math.max(cStart, s);
    if (overlap > 0) {
      conflicts.push({
        id: t.id,
        title: t.title,
        scheduled_start: t.scheduled_start,
        scheduled_end: t.scheduled_end,
        is_locked: Boolean(t.is_locked),
        overlapMins: overlap,
      });
    }
  }

  return {
    valid: conflicts.length === 0,
    conflicts,
  };
}

function computeEnergyAlignmentScore(slotStart, slotEnd, taskEnergy, energyBlocks) {
  if (!energyBlocks || energyBlocks.length === 0) {
    // Default natural chronotype heuristic: mornings favor high energy
    if (taskEnergy === 'high' && slotStart < 12 * 60 + 30) return 30;
    if (taskEnergy === 'low' && slotStart >= 13 * 60 && slotStart <= 16 * 60) return 25;
    return 10;
  }

  let bestScore = 0;
  for (const block of energyBlocks) {
    const bStart = timeToMinutes(block.start_time);
    const bEnd = timeToMinutes(block.end_time);
    if (bStart === null || bEnd === null) continue;

    const overlap = Math.min(slotEnd, bEnd) - Math.max(slotStart, bStart);
    if (overlap <= 0) continue;

    const coverageRatio = overlap / Math.max(15, slotEnd - slotStart);
    if (block.energy_level === taskEnergy) {
      bestScore = Math.max(bestScore, Math.round(45 * coverageRatio));
    } else if (
      (block.energy_level === 'high' && taskEnergy === 'low') ||
      (block.energy_level === 'low' && taskEnergy === 'high')
    ) {
      bestScore = Math.max(bestScore, -20);
    } else {
      bestScore = Math.max(bestScore, Math.round(15 * coverageRatio));
    }
  }

  return bestScore;
}

function computeFreeGaps(occupiedIntervals, dayStartMins, dayEndMins) {
  const sorted = occupiedIntervals
    .filter((iv) => iv.end > dayStartMins && iv.start < dayEndMins)
    .map((iv) => ({
      start: Math.max(dayStartMins, iv.start),
      end: Math.min(dayEndMins, iv.end),
    }))
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const iv of sorted) {
    if (!merged.length || iv.start > merged[merged.length - 1].end) {
      merged.push({ ...iv });
    } else {
      merged[merged.length - 1].end = Math.max(merged[merged.length - 1].end, iv.end);
    }
  }

  const gaps = [];
  let cursor = dayStartMins;
  for (const iv of merged) {
    if (iv.start > cursor) {
      gaps.push({ start: cursor, end: iv.start });
    }
    cursor = Math.max(cursor, iv.end);
  }
  if (cursor < dayEndMins) {
    gaps.push({ start: cursor, end: dayEndMins });
  }
  return gaps;
}

/**
 * Places candidate tasks into optimal conflict-free slots using Eisenhower priority,
 * cognitive energy matching, and automatic recovery buffers.
 */
function autoScheduleTasks({
  fixedTasks = [],
  candidateTasks = [],
  workStart = '08:30',
  workEnd = '18:00',
  energyBlocks = [],
  autoBufferMins = 10,
  dailyFocusCapMins = 360,
  minStartMins = null,
}) {
  const workStartMins = timeToMinutes(workStart) ?? 510;
  const workEndMins = timeToMinutes(workEnd) ?? 1080;
  const effectiveStart =
    minStartMins !== null
      ? Math.max(workStartMins, roundUpToStep(minStartMins, 15))
      : workStartMins;

  const occupied = fixedTasks
    .filter((t) => t.scheduled_start && t.scheduled_end && t.status !== 'rolled_over')
    .map((t) => ({
      start: timeToMinutes(t.scheduled_start),
      end: timeToMinutes(t.scheduled_end) + (t.energy_level === 'high' ? Math.min(10, autoBufferMins) : 0),
    }))
    .filter((iv) => iv.start !== null && iv.end !== null && iv.end > iv.start);

  let totalScheduledMins = fixedTasks
    .filter((t) => t.scheduled_start && t.scheduled_end && t.status !== 'rolled_over')
    .reduce((acc, t) => {
      const dur = (timeToMinutes(t.scheduled_end) || 0) - (timeToMinutes(t.scheduled_start) || 0);
      return acc + Math.max(0, dur);
    }, 0);

  const rankedCandidates = [...candidateTasks].sort((a, b) => {
    const pDiff = (PRIORITY_WEIGHT[b.priority] || 50) - (PRIORITY_WEIGHT[a.priority] || 50);
    if (pDiff !== 0) return pDiff;
    const eDiff = (b.energy_level === 'high' ? 1 : 0) - (a.energy_level === 'high' ? 1 : 0);
    if (eDiff !== 0) return eDiff;
    return (b.estimated_mins || 30) - (a.estimated_mins || 30);
  });

  const placements = [];
  const overflowTasks = [];

  for (const task of rankedCandidates) {
    const duration = Math.max(15, Number(task.estimated_mins) || 30);
    const bufferAfter =
      autoBufferMins > 0 && (duration >= 45 || task.energy_level === 'high')
        ? autoBufferMins
        : 5;

    if (effectiveStart >= workEndMins) {
      overflowTasks.push({ task, reason: 'Outside remaining work hours' });
      continue;
    }

    const freeGaps = computeFreeGaps(occupied, effectiveStart, workEndMins);
    let bestCandidate = null;

    for (const gap of freeGaps) {
      if (gap.end - gap.start < duration) continue;

      // Sample 15-minute steps inside gap to pick best energy alignment + earliest slot
      for (let pos = gap.start; pos + duration <= gap.end; pos += 5) {
        if (pos % 15 !== 0 && pos !== gap.start) continue;
        const energyScore = computeEnergyAlignmentScore(
          pos,
          pos + duration,
          task.energy_level || 'medium',
          energyBlocks
        );
        // Slight preference for earlier slots within matching energy windows
        const earlinessScore = Math.round(((workEndMins - pos) / Math.max(60, workEndMins - effectiveStart)) * 18);
        const totalScore = energyScore + earlinessScore;

        if (!bestCandidate || totalScore > bestCandidate.score) {
          bestCandidate = {
            startMins: pos,
            endMins: pos + duration,
            energyMatched: energyScore >= 25,
            score: totalScore,
          };
        }
      }
    }

    if (bestCandidate) {
      placements.push({
        id: task.id,
        title: task.title,
        priority: task.priority,
        energy_level: task.energy_level,
        scheduled_start: minutesToTime(bestCandidate.startMins),
        scheduled_end: minutesToTime(bestCandidate.endMins),
        energyMatched: bestCandidate.energyMatched,
      });

      occupied.push({
        start: bestCandidate.startMins,
        end: Math.min(workEndMins, bestCandidate.endMins + bufferAfter),
      });
      totalScheduledMins += duration;
    } else {
      overflowTasks.push({
        task,
        reason: 'No continuous conflict-free slot available today',
      });
    }
  }

  return {
    placements,
    overflowTasks,
    totalScheduledMins,
    burnoutWarning: totalScheduledMins > dailyFocusCapMins,
    burnoutExcessMins: Math.max(0, totalScheduledMins - dailyFocusCapMins),
  };
}

module.exports = {
  timeToMinutes,
  minutesToTime,
  detectConflicts,
  checkCandidateSlot,
  autoScheduleTasks,
};
