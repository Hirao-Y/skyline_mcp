// The input guide in English. Keep in step with guide_ja.js and the site's input page.
export const GUIDE_EN = `# Writing a SKYLINE input deck (schema_version 3)

SKYLINE computes skyshine dose rates around a box-shaped building by the line-beam
response function method. The deck is YAML. Unknown keys are errors (a misspelt key
must not silently change a result).

## Overall form
\`\`\`yaml
schema_version: 3            # required
title: "..."
rng_seed: 2001               # random seed (default 2001)
units: {length: m, wall_thickness: cm, energy: MeV, density: g/cm3}   # these are the defaults
model: {...}                 # optional, see below
mc: {...}                    # optional, see below
cases:                       # one or more
  - title: "..."
    building: {...}
    source: {...}
    detector: {...}
\`\`\`
- units.length: m | cm | ft — applies to EVERY length (bounds, positions, section extents).
- units.wall_thickness: cm | mm | m | in — wall thickness only.

## Building (a box; bounds are the INSIDE of the room; floor at z min, roof at z max)
\`\`\`yaml
building:
  bounds: {x: [-2, 2], y: [-2, 2], z: [0, 4]}
  uniform: {material: concrete, thickness: 300}   # default for all six faces
  walls:                                          # per-face overrides
    roof: {material: concrete, thickness: 30}
    x_max: void                                   # an open face
\`\`\`
- Faces: x_min, x_max, y_min, y_max, floor, roof.
- Materials: concrete (2.10 g/cm3), iron (7.80 g/cm3), void (opening).
- Wall data cover concrete 2–250 cm and iron 0.2–60 cm. Thinner walls are held at the thinnest
  value (warning WALL_THINNER_THAN_DATA, may under-estimate).
- A face can be divided into sections of different material/thickness (windows, doors):
  \`sections\` — see example 07 and the schema.
- Nothing goes below ground; the floor contributes to reflection inside the room.

## Source
\`\`\`yaml
source:
  particle: gamma              # gamma (photon) or neutron
  n_angle_histories: 20000     # angular histories per energy history
  n_energy_histories: 10       # energy histories per spectrum interval (>= 10)
  spectrum: {energies: [1, 1.5], cpd: [0, 1], total_intensity: 1}
  points:
    - {intensity_fraction: 1, position: [0, 0, 1]}
\`\`\`
- Energies up to 20 MeV. A neutron source also gives the secondary photons from air and walls.
- Spectrum forms: (1) interval bounds + cumulative probability + total_intensity (particles/s);
  (2) \`energies\` + \`intensities\` + \`interpolation: histogram\`; (3) \`lines: [{energy, intensity}]\`
  (e.g. Co-60: 1.173 and 1.332 MeV, intensity per second).
- Representative source spectra (metal-cask storage, photon and neutron) are given by
  skyline_get_source_spectrum.
- Several source points are allowed; intensity_fraction is their relative weight. Volume, surface
  and line sources can be generated as point sets with \`templates\` (uniform, gauss, cylinder,
  plane, line) — see the schema.
- Calculation time grows roughly in proportion to the number of spectrum intervals.

## Detectors
\`\`\`yaml
detector:
  dose_types: [eff_AP, H10]    # default eff_AP and H10
  positions:
    - {name: X100, position: [100, 0, 1]}
\`\`\`
- Dose types: eff_AP, eff_ISO (effective dose, ICRP 116), H10 (H*(10), ICRP 74),
  air_kerma (photons only), skin, lens, or all.
- The safety factor was verified for horizontal distances 100–2000 m (warning
  OUTSIDE_VERIFIED_DISTANCE outside).

## Settings that change the result (command line > case > top of deck > default)
\`\`\`yaml
model:
  room_order: 8          # wall interactions followed inside the room; 8 is the verified value
  safety_factor: true    # the declared safety factor F (on by default)
  enclosure_floor: true  # its lower limit when side walls enclose the source
mc:
  tolerance: 0.05        # repeat rounds until every detector total is within this relative error
  max_rounds: 20
air_density: 0.001205    # g/cm3 (default; the density the data were made at)
\`\`\`
- Keep safety_factor and enclosure_floor on unless the user explicitly asks otherwise; if they
  are turned off, say so with the result. Do not lower room_order below 8 without being asked.

## Terms for the results (as defined for Japanese site-boundary dose assessment)
- スカイシャイン線 (skyshine): does not pass the shield (wall) on the source–detector line, but goes over
  the wall (or through the roof / thin parts of walls) and is scattered in the atmosphere.
- 直接線 (direct radiation): everything transmitted through the shield on the source–detector line
  (scattering at the roof is not included).
- 直達線 = skyshine + direct radiation (everything reaching the site boundary); easily confused with 直接線.
- What arrives without interacting with a wall is 非散乱線 (uncollided), not 「直達」.
- Dose type notation: E(AP), E(ISO), H*(10).

## Workflow
1. Start from an example (skyline_list_examples / skyline_get_example); representative source
   spectra are in skyline_get_source_spectrum.
2. Check with skyline_validate (errors come with line and column).
3. Look at the geometry with skyline_geometry before calculating.
4. Calculate with skyline_run; read the result with skyline_get_result.
`;
