// Texts the AI reads (tool descriptions, instructions, input guide), in English.
// The Japanese version is ja.js; keep the two in step.

export const en = {
  instructions: `SKYLINE computes skyshine dose rates (radiation scattered in the air over and through a
box-shaped building) with the line-beam response function method. These tools call the SKYLINE
program installed on this computer.
Typical use: skyline_list_examples / skyline_get_example to start from an example (and
skyline_get_source_spectrum for representative spectra), skyline_get_input_guide for the deck format,
skyline_validate to check a deck, skyline_geometry to confirm the geometry, skyline_run to calculate and
skyline_get_result to read the result.
Dose rates are per hour (pSv/h or pGy/h) and include the source strength in the deck. Always report the
statistical error and the warnings with any number. The safety factor F is on by default; turn it off only
when the user asks, and say so with the result.`,

  tools: {
    skyline_info: {
      title: 'SKYLINE installation check',
      description: 'Check that the SKYLINE program and its data are found, and report their versions and this '
        + 'server\'s settings. Call this first when another SKYLINE tool reports SKYLINE_NOT_FOUND or a data error.',
    },
    skyline_get_input_guide: {
      title: 'How to write a SKYLINE deck',
      description: 'Return a short guide to the SKYLINE input deck (YAML, schema_version 3): building, walls and '
        + 'materials, source and spectrum forms, detectors and dose types, result-affecting settings, and the '
        + 'terms used for the results. Set include_schema to also get the full JSON schema of the deck '
        + '(about 30 kB) from the installed SKYLINE.',
      params: {
        include_schema: 'also return the JSON schema of the deck (default false)',
        lang: 'language of the guide: "en" or "ja" (default: the server\'s language)',
      },
    },
    skyline_list_examples: {
      title: 'List SKYLINE example decks',
      description: 'List the example input decks that come with SKYLINE (open roof, concrete and iron roofs, photon '
        + 'and neutron sources, a silo, a wall with a window, several cases, site boundary, cask storage with '
        + 'representative source spectra). Starting from the closest example is the easiest way to write a deck.',
    },
    skyline_get_example: {
      title: 'Get a SKYLINE example deck',
      description: 'Return the text of one example deck (with its explanatory comments). The name is as listed by '
        + 'skyline_list_examples; the number alone (e.g. "02") is also accepted.',
      params: { name: 'example name, e.g. "02_roof_30cm_photon" or "02"' },
    },
    skyline_get_source_spectrum: {
      title: 'Representative source spectra',
      description: 'Representative source energy spectra, ready to paste into a deck as source.spectrum '
        + '(normalised to 1; put the real source strength in total_intensity). Without a name, lists them. '
        + 'Each comes with its origin and the cautions for its use, which should be passed on to the user.',
      params: { name: 'spectrum name as listed (omit to list them)' },
    },
    skyline_validate: {
      title: 'Check a SKYLINE deck',
      description: 'Read and check a SKYLINE input deck without calculating (a few milliseconds). Returns valid: true '
        + 'with the number of cases, or the errors with code, message, line and column (line and column refer '
        + 'to the deck text as given). Always check a deck before running it.',
    },
    skyline_geometry: {
      title: 'Geometry of a SKYLINE deck',
      description: 'Check a deck and return, for each case, the geometry as SKYLINE reads it: inner bounds of the '
        + 'building (m), every face with material and thickness (cm) and any sections (windows, doors), the '
        + 'source points and the detector positions with their horizontal distance from the building centre. '
        + 'Use it to confirm that the deck describes what was intended before calculating.',
    },
    skyline_run: {
      title: 'Calculate with SKYLINE',
      description: 'Check the deck and start the calculation as a job. If it finishes within wait_seconds '
        + '(default 20), the result is returned at once (as skyline_get_result would); otherwise a job_id is '
        + 'returned and the result is read later with skyline_get_result. Calculations take seconds to minutes '
        + '(longer with thick roofs, far detectors, a tolerance, or many spectrum intervals). '
        + 'Options given here override the deck. Leave safety_factor and enclosure_floor unset unless the user '
        + 'explicitly asks to turn them off.',
      params: {
        deck_yaml: 'the deck text (YAML). Give this or deck_path.',
        deck_path: 'full path of a deck file on this computer. Give this or deck_yaml.',
        seed: 'random seed (--seed)',
        angular_histories: 'angular histories per energy history (--angular-histories)',
        energy_histories: 'energy histories per spectrum interval (--energy-histories)',
        dose_types: 'dose types to compute (--dose-types); default from the deck, else eff_AP and H10',
        room_order: 'wall interactions followed inside the room (--room-order); 8 is the verified value',
        safety_factor: 'the declared safety factor F (--safety-factor). Only set false when the user asks.',
        enclosure_floor: 'the lower limit of F for an enclosed source (--enclosure-floor). Only set false when the user asks.',
        tolerance: 'relative statistical tolerance, e.g. 0.05: rounds are repeated until every detector total is within it (--tol)',
        max_rounds: 'upper limit of rounds with a tolerance (--max-rounds, default 20)',
        threads: 'threads to use (does not change the result; default: the server setting or all cores)',
        report_lang: 'language of the text report file: "en" or "ja" (the JSON result is always English)',
        wait_seconds: 'seconds to wait for the result before returning a job_id (0–120, default 20)',
        label: 'a short label to recognise the job by',
      },
    },
    skyline_get_result: {
      title: 'Result or state of a SKYLINE job',
      description: 'Return the state of a calculation job, and its result when finished: per case the summary '
        + '(detector × dose type: total, unit, statistical error), the settings used with their origin, and all '
        + 'warnings (grouped by code). detail "detectors" adds the breakdown (uncollided / scattered, by particle, '
        + 'channel, component and wall) and "full" returns the whole result JSON. Without job_id, lists recent jobs.',
      params: {
        job_id: 'the job_id returned by skyline_run (omit to list recent jobs)',
        detail: '"summary" (default), "detectors" (adds the breakdown) or "full" (the whole result JSON)',
        case: 'only this case (1-based)',
        detectors: 'only these detectors (names)',
        dose_types: 'only these dose types',
        include_report: 'also return the text report of SKYLINE (for reading or saving it; take numbers from the result, not from the report)',
      },
    },
    skyline_cancel_job: {
      title: 'Stop a SKYLINE job',
      description: 'Stop a running or waiting calculation job. Its files are kept until the jobs are cleaned up.',
      params: { job_id: 'the job to stop' },
    },
  },

  deckParams: {
    deck_yaml: 'the deck text (YAML). Give this or deck_path.',
    deck_path: 'full path of a deck file on this computer. Give this or deck_yaml.',
  },

  next: {
    valid: 'Look at the geometry with skyline_geometry, then run the calculation with skyline_run.',
    invalid: 'Fix the errors (see skyline_get_input_guide or an example) and check again.',
    running: (s) => `The calculation is still running. Call skyline_get_result with this job_id in about ${s} seconds.`,
    queued: 'The job waits for another calculation to finish. Call skyline_get_result with this job_id later.',
  },
};
