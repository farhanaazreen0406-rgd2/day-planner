/**
 * AI Smart Task Breakdown & Estimation Calibration Service
 * - Uses Google Gemini API (v1beta generateContent) if GEMINI_API_KEY is configured
 * - Falls back seamlessly to a context-aware heuristic decomposer when offline or keyless
 */

async function generateSubtasksWithGemini(title, totalMins, lang = 'en') {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const langHint = lang === 'bm' ? 'Bahasa Melayu' : 'English';
  const prompt = `Break down the task "${title}" (total budget ~${totalMins} minutes) into 3 to 4 concrete, actionable sub-tasks in ${langHint}. Return ONLY valid JSON array with objects: [{"title": "...", "estimated_mins": 25, "energy_level": "high"|"medium"|"low"}].`;

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.3,
          },
        }),
      }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    const parsed = JSON.parse(rawText);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return { source: 'gemini_ai', subtasks: parsed.slice(0, 5) };
    }
  } catch {
    return null;
  }
  return null;
}

function heuristicTaskBreakdown(title, totalMins = 60, lang = 'en') {
  const lower = title.toLowerCase();
  const budget = Math.max(30, Number(totalMins) || 60);
  const m1 = Math.max(15, Math.round((budget * 0.25) / 5) * 5);
  const m2 = Math.max(15, Math.round((budget * 0.5) / 5) * 5);
  const m3 = Math.max(15, budget - m1 - m2);

  const isCode = /(api|code|bug|ui|react|node|sql|database|feature|deploy|auth|test|sistem|koding)/i.test(lower);
  const isStudy = /(study|exam|read|research|chapter|revision|belajar|nota|ulangkaji|laporan|report)/i.test(lower);

  if (isCode) {
    return {
      source: 'smart_rule_engine',
      subtasks:
        lang === 'bm'
          ? [
              { title: `Rangka spesifikasi & kontrak data: ${title}`, estimated_mins: m1, energy_level: 'high' },
              { title: `Bangunkan logik teras & integrasi: ${title}`, estimated_mins: m2, energy_level: 'high' },
              { title: `Uji kes tepi (edge cases) & kemas kini kod`, estimated_mins: m3, energy_level: 'medium' },
            ]
          : [
              { title: `Scope edge cases & interface contract: ${title}`, estimated_mins: m1, energy_level: 'high' },
              { title: `Implement core logic & integration: ${title}`, estimated_mins: m2, energy_level: 'high' },
              { title: `Verify edge cases & run regression checks`, estimated_mins: m3, energy_level: 'medium' },
            ],
    };
  }

  if (isStudy) {
    return {
      source: 'smart_rule_engine',
      subtasks:
        lang === 'bm'
          ? [
              { title: `Kumpul sumber rujukan & rangka isi utama: ${title}`, estimated_mins: m1, energy_level: 'medium' },
              { title: `Sesi fokus penulisan / pemahaman mendalam`, estimated_mins: m2, energy_level: 'high' },
              { title: `Semak semula, ringkaskan & kemaskan draf`, estimated_mins: m3, energy_level: 'low' },
            ]
          : [
              { title: `Outline key concepts & gather references: ${title}`, estimated_mins: m1, energy_level: 'medium' },
              { title: `Deep focus synthesis / drafting block`, estimated_mins: m2, energy_level: 'high' },
              { title: `Review, polish & active-recall summary`, estimated_mins: m3, energy_level: 'low' },
            ],
    };
  }

  return {
    source: 'smart_rule_engine',
    subtasks:
      lang === 'bm'
        ? [
            { title: `Persediaan & senarai semak awal: ${title}`, estimated_mins: m1, energy_level: 'low' },
            { title: `Pelaksanaan utama fokus: ${title}`, estimated_mins: m2, energy_level: 'high' },
            { title: `Semakan akhir & penutupan tugasan`, estimated_mins: m3, energy_level: 'low' },
          ]
        : [
            { title: `Prep inputs & quick checklist: ${title}`, estimated_mins: m1, energy_level: 'low' },
            { title: `Execute primary deliverable: ${title}`, estimated_mins: m2, energy_level: 'high' },
            { title: `Final QA check & wrap-up notes`, estimated_mins: m3, energy_level: 'low' },
          ],
  };
}

async function breakdownTask(title, totalMins = 60, lang = 'en') {
  const aiResult = await generateSubtasksWithGemini(title, totalMins, lang);
  if (aiResult) return aiResult;
  return heuristicTaskBreakdown(title, totalMins, lang);
}

module.exports = {
  breakdownTask,
};
