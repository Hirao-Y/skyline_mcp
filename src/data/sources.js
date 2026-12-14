// Representative source spectra, as published on the SKYLINE site ("代表的な線源スペクトル",
// guide/sources) and used in examples 12 and 13.  Keep in step with the site.
// Every spectrum is normalised to 1: the source strength goes in total_intensity.

const PHOTON_ENVELOPE_1 = {
  energies: [0.01, 0.05, 0.1, 0.2, 0.3, 0.4, 0.6, 0.8, 1, 1.33, 1.66, 2, 2.5, 3, 4, 5, 6.5, 8, 10],
  cpd: [0, 0.26462, 0.37859, 0.49255, 0.55922, 0.60652, 0.67319, 0.72049, 0.75718, 0.80407,
    0.84051, 0.85914, 0.88145, 0.89969, 0.92845, 0.95077, 0.97700, 0.99777, 1],
};

const NEUTRON_CM242_22G = {
  energies: [0.000583, 0.00335, 0.111, 0.55, 1.11, 1.83, 2.35, 2.46, 3.01, 4.06, 4.96, 6.36],
  cpd: [0, 0.00018, 0.01664, 0.22607, 0.47313, 0.61649, 0.73666, 0.76518, 0.89053, 0.98849, 0.9994, 1],
};

const NEUTRON_CM242_FINE = {
  energies: [0.001, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9,
    2.0, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 3.0, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9,
    4.0, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 5.0, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9,
    6.0, 6.1, 6.2, 6.3],
  cpd: [0, 0.01376, 0.04438, 0.08699, 0.14359, 0.19828, 0.25433, 0.31036, 0.35851, 0.40187, 0.43993, 0.47031,
    0.49773, 0.52058, 0.54034, 0.55872, 0.57611, 0.59340, 0.61086, 0.63026, 0.65121, 0.67364, 0.69799,
    0.72370, 0.74970, 0.77547, 0.80059, 0.82459, 0.84751, 0.86922, 0.88875, 0.90612, 0.92189, 0.93587,
    0.94759, 0.95737, 0.96569, 0.97250, 0.97803, 0.98268, 0.98651, 0.98972, 0.99235, 0.99446, 0.99612,
    0.99735, 0.99820, 0.99870, 0.99904, 0.99929, 0.99946, 0.99954, 0.99961, 0.99967, 0.99973, 0.99978,
    0.99983, 0.99987, 0.99991, 0.99994, 0.99996, 0.99998, 0.99999, 1],
};

const ORIGIN_BOOK = {
  en: 'the report 「使用済燃料中間貯蔵施設（金属キャスク）の直接線・スカイシャイン線量の評価手法について」 '
    + '(Japan Nuclear Technology Institute, 原子力推進協会). Bibliographic details are being confirmed.',
  ja: '「使用済燃料中間貯蔵施設（金属キャスク）の直接線・スカイシャイン線量の評価手法について」（原子力推進協会の図書）',
};

export const SOURCES = [
  {
    name: 'cask_photon_envelope_1',
    particle: 'gamma',
    example: '12_cask_storage_photon',
    title: {
      en: 'Metal-cask storage building, photons ("envelope spectrum 1"), 10 keV–10 MeV, 18 groups',
      ja: '金属キャスクの貯蔵建屋、光子（包絡スペクトル－1）、10 keV〜10 MeV、18 群',
    },
    origin: {
      en: 'Table "envelope spectrum 1" of ' + ORIGIN_BOOK.en,
      ja: ORIGIN_BOOK.ja + 'の表「包絡スペクトル－1」。書誌の詳細は確認中。',
    },
    notes: {
      en: [
        'The photon source when the surface of a metal cask of an interim spent-fuel storage facility is taken as the source.',
        'Not the spectrum of a real cask: a conservative envelope. Groups 1–8 (high energies, which govern attenuation in '
          + 'concrete) are set above the model cask spectrum; groups 9–18 take one common value so that the whole is 1.',
        'The source states a margin of about 2 over a representative spectrum for building concrete 60–140 cm.',
        'Group structure: DLC-23 photon 18 groups. Above 2 MeV 14 %, above 1 MeV 24 %, below 0.1 MeV 38 %.',
      ],
      ja: [
        '使用済燃料の中間貯蔵施設で、金属キャスクの表面を線源とみなすときの光子のスペクトル。',
        '実際のキャスクのスペクトルそのものではなく、安全側に作った包絡スペクトル。コンクリートでの減衰に効く高エネルギー側'
          + '（1〜8 群）でモデルキャスクのスペクトルを上回るように値を置き、残りの 9〜18 群を一律の値にして全体を 1 に規格化している。',
        '出典には、建屋のコンクリート厚 60〜140 cm で、代表的なスペクトルに対して約 2 倍の裕度になると書かれている。',
        '群構造: DLC-23 の光子 18 群。2 MeV 以上が 14 %、1 MeV 以上が 24 %、0.1 MeV 未満が 38 %。',
      ],
    },
    spectrum: PHOTON_ENVELOPE_1,
  },
  {
    name: 'cask_neutron_cm242_an_22group',
    particle: 'neutron',
    example: '13_cask_storage_neutron',
    title: {
      en: 'Metal-cask storage building, neutrons (Cm-242 (α,n) in UO2), DLC-23 22-group form, up to 6.36 MeV',
      ja: '金属キャスクの貯蔵建屋、中性子（UO2 中の Cm-242 の (α,n)）、DLC-23 の 22 群の形、6.36 MeV まで',
    },
    origin: {
      en: 'The same report takes neutron "envelope spectrum 1" as the Cm-242 (α,n) spectrum but gives no values; '
        + 'these values were COMPUTED BY THE AUTHOR OF SKYLINE (JENDL/AN-2005 O-17 and O-18, thick UO2 target, '
        + 'level-by-level two-body kinematics) and need not equal what the report used.',
      ja: '同じ出典は、中性子の包絡スペクトル－1 を Cm-242 の (α,n) 反応のスペクトルとしているが、数値を載せていない。'
        + 'この値は SKYLINE の作者が計算したもの（JENDL/AN-2005 の O-17 と O-18、UO2 の厚いターゲット、準位ごとの二体反応の運動学）'
        + 'で、出典が使った値と同じとは限らない。',
    },
    notes: {
      en: [
        'Yield 3.4e-8 neutrons per alpha, mean energy 1.5 MeV, maximum about 6.3 MeV; above 2 MeV 35 %, above 3 MeV 11 %.',
        'The source states a margin of about 1.3 over a representative spectrum for building concrete 60–140 cm.',
        'Only the (α,n) part: real spent fuel also has spontaneous fission (Cm-244 etc.).',
        'The shape is uncertain: using the statistical-model spectrum throughout gives mean 1.4 MeV and 4 % above 3 MeV; '
          + 'the values here are harder (on the safe side).',
        'In the example building the 22-group form and the 0.1 MeV form agree within 2–3 %; the 22-group form is faster.',
      ],
      ja: [
        '収量は α 線 1 個あたり 3.4e-8 個、平均エネルギー 1.5 MeV、最大約 6.3 MeV。2 MeV 超が 35 %、3 MeV 超が 11 %。',
        '出典には、建屋のコンクリート厚 60〜140 cm で、代表的なスペクトルに対して約 1.3 倍の裕度になると書かれている。',
        '(α,n) だけのスペクトル。実際の使用済燃料には自発核分裂（Cm-244 など）の成分もある。',
        '形には不確かさがある。統計模型のスペクトルを全体に使うと平均 1.4 MeV、3 MeV 超が 4 % になる。ここの値のほうが硬く、安全側。',
        '例題の建屋では、22 群の形と 0.1 MeV 刻みの形の差は 2〜3 % 以内。22 群の形のほうが速い。',
      ],
    },
    spectrum: NEUTRON_CM242_22G,
  },
  {
    name: 'cask_neutron_cm242_an_fine',
    particle: 'neutron',
    example: null,
    title: {
      en: 'Metal-cask storage building, neutrons (Cm-242 (α,n) in UO2), 0.1 MeV steps, up to 6.3 MeV',
      ja: '金属キャスクの貯蔵建屋、中性子（UO2 中の Cm-242 の (α,n)）、0.1 MeV 刻み、6.3 MeV まで',
    },
    origin: null, // same as the 22-group form (filled in below)
    notes: {
      en: ['The same spectrum as cask_neutron_cm242_an_22group, in 0.1 MeV steps (the first bound is 0.001 MeV). '
        + 'About five times as many intervals, so the calculation takes correspondingly longer.'],
      ja: ['cask_neutron_cm242_an_22group と同じスペクトルを 0.1 MeV 刻みにしたもの（最初の境界は 0.001 MeV）。'
        + '区切りが約 5 倍なので、計算にもその分だけ時間がかかる。'],
    },
    spectrum: NEUTRON_CM242_FINE,
  },
];
SOURCES[2].origin = SOURCES[1].origin;
SOURCES[2].notes.en.push(...SOURCES[1].notes.en.slice(0, 4));
SOURCES[2].notes.ja.push(...SOURCES[1].notes.ja.slice(0, 4));

/** The spectrum as it goes into a deck (YAML text, indented for source:). */
export function spectrumYaml(s) {
  const fmt = (a) => '[' + a.join(', ') + ']';
  return `    source:\n      particle: ${s.particle}\n      spectrum:\n        biased: false\n`
    + `        energies: ${fmt(s.spectrum.energies)}\n        cpd: ${fmt(s.spectrum.cpd)}\n`
    + '        total_intensity: 1      # replace with the source strength (particles per second)\n';
}
