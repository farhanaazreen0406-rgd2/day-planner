import { formatTodayLocal, shiftDateStr } from './api';

/**
 * Bilingual (English + Bahasa Melayu) Natural Language Task Parser
 * Examples:
 * - "Finish REST API tomorrow 2:30pm 90m #code !urgent @deep"
 * - "Siapkan laporan esok 10pg 45m #belajar !penting @fokus"
 */
export function parseNaturalTaskInput(rawInput, categories = [], defaultDate = formatTodayLocal()) {
  let working = String(rawInput || '').trim();

  let task_date = defaultDate;
  let scheduled_start = null;
  let estimated_mins = 30;
  let priority = 'important';
  let energy_level = 'medium';
  let category_id = categories[0]?.id || null;
  let matchedCategoryName = categories[0]?.name || '';

  // 1. Date keywords (EN + BM)
  if (/\b(tomorrow|tmr|esok)\b/i.test(working)) {
    task_date = shiftDateStr(formatTodayLocal(), 1);
    working = working.replace(/\b(tomorrow|tmr|esok)\b/gi, ' ');
  } else if (/\b(today|hari\s+ini)\b/i.test(working)) {
    task_date = formatTodayLocal();
    working = working.replace(/\b(today|hari\s+ini)\b/gi, ' ');
  }

  // 2. Priority tokens (!urgent, !segera, !important, !penting, !delegate, !low, !rendah)
  const prioMatch = working.match(/!(urgent_important|urgent|do|segera|kritikal|important|penting|delegate|cepat|low|rendah)\b/i);
  if (prioMatch) {
    const token = prioMatch[1].toLowerCase();
    if (['urgent_important', 'urgent', 'do', 'segera', 'kritikal'].includes(token)) {
      priority = 'urgent_important';
    } else if (['important', 'penting'].includes(token)) {
      priority = 'important';
    } else if (['delegate', 'cepat'].includes(token)) {
      priority = 'urgent';
    } else {
      priority = 'low';
    }
    working = working.replace(prioMatch[0], ' ');
  }

  // 3. Energy tokens (@deep, @high, @fokus, @med, @low, @admin, @ringan)
  const energyMatch = working.match(/@(deep|high|fokus|medium|med|low|admin|ringan)\b/i);
  if (energyMatch) {
    const token = energyMatch[1].toLowerCase();
    if (['deep', 'high', 'fokus'].includes(token)) energy_level = 'high';
    else if (['low', 'admin', 'ringan'].includes(token)) energy_level = 'low';
    else energy_level = 'medium';
    working = working.replace(energyMatch[0], ' ');
  }

  // 4. Category hashtag (#code, #koding, #belajar, #study, #kerja, #work, #admin, #health)
  const catMatch = working.match(/#([a-zA-Z0-9_-]+)/);
  if (catMatch && categories.length > 0) {
    const tag = catMatch[1].toLowerCase();
    const found = categories.find(
      (c) =>
        c.name.toLowerCase().includes(tag) ||
        (c.name_bm && c.name_bm.toLowerCase().includes(tag)) ||
        (tag === 'work' && c.icon === 'code') ||
        (tag === 'kerja' && c.icon === 'code') ||
        (tag === 'study' && c.icon === 'book')
    );
    if (found) {
      category_id = found.id;
      matchedCategoryName = found.name;
    }
    working = working.replace(catMatch[0], ' ');
  }

  // 5. Duration (e.g. 90m, 45min, 45 minit, 1.5h, 2j, 2 jam)
  const durMinMatch = working.match(/\b(\d{1,3})\s*(?:m|min|mins|minit)\b/i);
  const durHrMatch = working.match(/\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|jam|j)\b/i);
  if (durMinMatch) {
    estimated_mins = Math.max(5, Math.min(480, Number(durMinMatch[1])));
    working = working.replace(durMinMatch[0], ' ');
  } else if (durHrMatch) {
    estimated_mins = Math.max(10, Math.min(480, Math.round(Number(durHrMatch[1]) * 60)));
    working = working.replace(durHrMatch[0], ' ');
  }

  // 6. Time (e.g. 9am, 2:30pm, 14:30, 10pg, 2ptg, 9mlm)
  const time12Match = working.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm|pg|pagi|ptg|petang|tgh|mlm|malam)\b/i);
  const time24Match = working.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);

  if (time12Match) {
    let hr = Number(time12Match[1]);
    const mn = Number(time12Match[2] || '0');
    const mer = time12Match[3].toLowerCase();
    const isPM = ['pm', 'ptg', 'petang', 'mlm', 'malam'].includes(mer) || (mer === 'tgh' && hr === 12);
    const isAM = ['am', 'pg', 'pagi'].includes(mer);
    if (isPM && hr < 12) hr += 12;
    if (isAM && hr === 12) hr = 0;
    scheduled_start = `${String(hr).padStart(2, '0')}:${String(mn).padStart(2, '0')}`;
    working = working.replace(time12Match[0], ' ');
  } else if (time24Match) {
    const hr = Number(time24Match[1]);
    const mn = Number(time24Match[2]);
    scheduled_start = `${String(hr).padStart(2, '0')}:${String(mn).padStart(2, '0')}`;
    working = working.replace(time24Match[0], ' ');
  }

  const cleanTitle = working.replace(/\s+/g, ' ').trim();

  return {
    title: cleanTitle,
    task_date,
    scheduled_start,
    estimated_mins,
    priority,
    energy_level,
    category_id,
    matchedCategoryName,
  };
}
