// The geometry export of SKYLINE (--validate --out-scene-json) is written for the
// web app's drawing, in feet.  Here it is turned into a compact description in the
// units of the deck's defaults: metres for lengths, centimetres for wall thickness.

const FT_M = 0.3048;
const FT_CM = 30.48;

const tidy = (v) => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(10)) : v);
const m = (ft) => tidy(ft * FT_M);
const cm = (ft) => tidy(ft * FT_CM);

function particleName(p) {
  if (!p) return null;
  if (/gamma|photon/i.test(p)) return 'photon';
  if (/neutron/i.test(p)) return 'neutron';
  return p;
}

function wall(w) {
  const out = { face: w.id };
  if (w.is_void || w.material === 'void') {
    out.material = 'void';
  } else {
    out.material = w.material;
    out.thickness_cm = cm(w.thickness_ft);
  }
  if (w.sections) {
    const s = w.sections;
    out.sections = {
      horizontal_axis: s.axis_h,
      vertical_axis: s.axis_v,
      horizontal_dividers_m: (s.hl_ft || []).map(m),
      vertical_dividers_m: (s.vl_ft || []).map(m),
      cells: (s.cells || []).map((c) => (c.material === 'void'
        ? { material: 'void' }
        : { material: c.material, thickness_cm: cm(c.thickness_ft) })),
      note: 'cells are listed in the order SKYLINE stores them (from the low end of each axis)',
    };
  }
  return out;
}

// Volume and surface sources (templates) can make thousands of points: list the first
// ones only and describe the whole set by its extent.
export const MAX_LISTED_SOURCES = 50;

function sourcePoints(list) {
  const pts = list.map((s) => ({
    name: s.name,
    position_m: (s.position_ft || []).map(m),
    intensity_fraction: tidy(s.weight),
  }));
  if (pts.length <= MAX_LISTED_SOURCES) return { sources: pts };
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) {
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p.position_m[i]);
      hi[i] = Math.max(hi[i], p.position_m[i]);
    }
  }
  return {
    sources: pts.slice(0, MAX_LISTED_SOURCES),
    source_points_total: pts.length,
    source_points_extent_m: { x: [lo[0], hi[0]], y: [lo[1], hi[1]], z: [lo[2], hi[2]] },
    sources_note: `only the first ${MAX_LISTED_SOURCES} of ${pts.length} source points are listed`,
  };
}

/** @param {object} scene one parsed scene JSON (one case) */
export function summarizeScene(scene) {
  const b = scene.building || {};
  const bf = b.bounds_ft || {};
  const bounds = {
    x: (bf.x || []).map(m),
    y: (bf.y || []).map(m),
    z: (bf.z || []).map(m),
  };
  const size = {
    x: tidy(bounds.x[1] - bounds.x[0]),
    y: tidy(bounds.y[1] - bounds.y[0]),
    z: tidy(bounds.z[1] - bounds.z[0]),
  };
  const cx = (bounds.x[0] + bounds.x[1]) / 2;
  const cy = (bounds.y[0] + bounds.y[1]) / 2;

  return {
    case: scene.meta?.case_index ?? null,
    title: scene.meta?.title ?? null,
    particle: particleName(scene.meta?.particle),
    building: {
      inner_bounds_m: bounds,
      inner_size_m: size,
      walls: (b.walls || []).map(wall),
    },
    ...sourcePoints(scene.sources || []),
    detectors: (scene.detectors || []).map((d) => {
      const p = (d.position_ft || []).map(m);
      return {
        name: d.name,
        position_m: p,
        horizontal_distance_from_building_centre_m: tidy(Math.hypot(p[0] - cx, p[1] - cy)),
      };
    }),
  };
}
