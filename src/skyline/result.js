// Making the structured result of SKYLINE (--out-json, schema skyline.result) easy for an AI
// to report: the summary by default, the breakdown on request, and every warning kept.

// Warnings that say a setting was changed from the verified one, or that the result may be
// low: these must be stated with any number taken from the result.
const MUST_STATE = new Set([
  'SAFETY_FACTOR_OFF', 'ENCLOSURE_FLOOR_OFF', 'ROOM_ORDER_NOT_VERIFIED', 'REFLECTION_OFF',
  'WALL_THINNER_THAN_DATA', 'TOLERANCE_NOT_MET',
]);

const uniq = (a) => [...new Set(a.filter((x) => x !== undefined && x !== null))];

/** All warnings, grouped by code / severity / case / message, with the detectors and dose types they concern. */
export function groupWarnings(warnings = []) {
  const groups = new Map();
  for (const w of warnings) {
    const key = [w.code, w.severity, w.case, w.message].join('\u0000');
    let g = groups.get(key);
    if (!g) {
      g = { code: w.code, severity: w.severity, case: w.case, message: w.message, count: 0, detectors: [], dose_types: [] };
      groups.set(key, g);
    }
    g.count++;
    g.detectors.push(w.detector);
    g.dose_types.push(w.dose_type);
  }
  const order = { serious: 0, caution: 1, info: 2 };
  return [...groups.values()]
    .map((g) => {
      const out = { ...g, detectors: uniq(g.detectors), dose_types: uniq(g.dose_types) };
      if (!out.detectors.length) delete out.detectors;
      if (!out.dose_types.length) delete out.dose_types;
      return out;
    })
    .sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3) || (a.case ?? 0) - (b.case ?? 0));
}

/** Sentences that must go with any number from this result. */
export function attention(result) {
  const out = [];
  const seen = new Set();
  for (const w of result.warnings || []) {
    if (!(MUST_STATE.has(w.code) || w.severity === 'serious')) continue;
    const key = w.code + '|' + w.message;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(`${w.code} (${w.severity}${w.case ? `, case ${w.case}` : ''}): ${w.message}`);
  }
  return out;
}

function pickDoses(doses, types, full) {
  const out = {};
  for (const [t, d] of Object.entries(doses || {})) {
    if (types && !types.includes(t)) continue;
    if (full) { out[t] = d; continue; }
    out[t] = {
      unit: d.unit,
      total: d.total,
      stat_error_pct: d.stat_error_pct,
      uncollided: d.uncollided,
      scattered: d.scattered,
      by_particle_at_detector: d.by_particle_at_detector,
      by_channel: d.by_channel,
      by_component: d.by_component,
      by_wall: d.by_wall,
    };
  }
  return out;
}

/**
 * @param {object} result   parsed result.json
 * @param {{detail?: string, case?: number, detectors?: string[], dose_types?: string[]}} opt
 */
export function summarizeResult(result, opt = {}) {
  const detail = opt.detail || 'summary';
  const wantCase = (c) => !opt.case || c.index === opt.case;
  const wantDet = (name) => !opt.detectors || opt.detectors.includes(name);
  const wantType = (t) => !opt.dose_types || opt.dose_types.includes(t);

  const cases = (result.cases || []).filter(wantCase).map((c) => {
    const out = {
      index: c.index,
      title: c.title,
      particle: c.source?.particle,
      source_strength_per_s: c.source?.total_intensity_per_s,
      model: c.model,
      monte_carlo: c.monte_carlo,
      summary: (c.summary || []).filter((r) => wantDet(r.detector) && wantType(r.dose_type)),
    };
    if (c.wall_data_edges?.outside_tabulated_range?.length) out.wall_data_edges = c.wall_data_edges;
    if (detail === 'detectors') {
      out.detectors = (c.detectors || []).filter((d) => wantDet(d.name)).map((d) => ({
        name: d.name,
        position_m: d.position_m,
        horizontal_distance_m: d.horizontal_distance_m,
        doses: pickDoses(d.doses, opt.dose_types, false),
      }));
    }
    return out;
  });

  const warnings = (result.warnings || []).filter((w) => !opt.case || !w.case || w.case === opt.case);
  const out = {
    title: result.run?.master_title ?? null,
    program: result.program,
    attention: attention({ warnings }),
    settings: result.run?.settings,
    seed: result.run?.seed,
    air_density_g_cm3: result.run?.air_density_g_cm3,
    cases,
    warnings: groupWarnings(warnings),
    how_to_read: result.how_to_read,
  };
  if (detail === 'detectors') out.legend = result.legend;
  if (detail === 'full') out.result = result;
  return out;
}
