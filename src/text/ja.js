// AI が読む文（ツールの説明、サーバの指示、入力の手引き）の日本語版。
// 英語版 en.js と内容をそろえること。

export const ja = {
  instructions: `SKYLINE は、直方体の建屋の上や屋根を通って大気中で散乱してくる放射線（スカイシャイン線）の
線量率を、線ビーム応答関数の方法で計算するプログラムである。これらのツールは、このコンピュータに
入れた SKYLINE を呼び出す。
使い方の流れ: skyline_list_examples / skyline_get_example で近い例題から始める（代表的な線源スペクトルは
skyline_get_source_spectrum）。入力の書式は skyline_get_input_guide。skyline_validate で入力を検査し、
skyline_geometry で形状を確かめ、skyline_run で計算し、skyline_get_result で結果を読む。
線量率は 1 時間あたり（pSv/h または pGy/h）で、入力の線源強度を含む。数値を伝えるときは、必ず統計誤差と
警告も伝えること。安全係数 F は既定で入っている。外すのは利用者が求めたときだけにし、外したときはそのことを
結果と一緒に伝えること。`,

  tools: {
    skyline_info: {
      title: 'SKYLINE の導入の確認',
      description: 'SKYLINE のプログラムとデータが見つかるかを確かめ、それぞれの版と、このサーバの設定を返す。'
        + '他のツールが SKYLINE_NOT_FOUND やデータの誤りを返したときは、まずこれを呼ぶ。',
    },
    skyline_get_input_guide: {
      title: 'SKYLINE の入力の書き方',
      description: 'SKYLINE の入力（YAML、schema_version 3）の書き方の要点を返す。建屋・壁・材料、線源とスペクトルの書き方、'
        + '検出点と線量の種類、結果を左右する設定、結果を説明するときの用語。include_schema を true にすると、'
        + '入れてある SKYLINE の入力の JSON スキーマ全体（約 30 kB）も返す。',
      params: {
        include_schema: '入力の JSON スキーマも返す（既定 false）',
        lang: '手引きの言語。"en" または "ja"（既定はサーバの言語）',
      },
    },
    skyline_list_examples: {
      title: 'SKYLINE の例題の一覧',
      description: 'SKYLINE に付いている例題の入力の一覧を返す（屋根のない部屋、コンクリートと鉄の屋根、光子と中性子の線源、'
        + 'サイロ、窓のある壁、複数のケース、敷地境界、代表的な線源スペクトルを使ったキャスクの貯蔵建屋）。'
        + '入力を書くときは、いちばん近い例題から始めるのが簡単である。',
    },
    skyline_get_example: {
      title: 'SKYLINE の例題を取り出す',
      description: '例題 1 件の入力の全文（説明のコメント付き）を返す。名前は skyline_list_examples の一覧のとおり。'
        + '番号だけ（例 "02"）でもよい。',
      params: { name: '例題の名前。例 "02_roof_30cm_photon" または "02"' },
    },
    skyline_get_source_spectrum: {
      title: '代表的な線源スペクトル',
      description: '代表的な線源のエネルギースペクトルを、入力の source.spectrum にそのまま書ける形で返す'
        + '（全体を 1 に規格化。実際の線源強度は total_intensity に入れる）。名前を省くと一覧を返す。'
        + 'それぞれの出典と使うときの注意も返すので、利用者に伝えること。',
      params: { name: '一覧にあるスペクトルの名前（省くと一覧）' },
    },
    skyline_validate: {
      title: 'SKYLINE の入力の検査',
      description: 'SKYLINE の入力を読んで検査する（計算はしない。数ミリ秒）。正しければ valid: true とケースの数を、'
        + '誤りがあれば、コード・内容・行・列を返す（行と列は渡した入力の文字列のもの）。計算の前に必ず検査すること。',
    },
    skyline_geometry: {
      title: 'SKYLINE の入力が表す形状',
      description: '入力を検査し、SKYLINE が読み取った形状をケースごとに返す。建屋の内のり（m）、面ごとの材料と厚さ（cm）と'
        + '区切り（窓・扉など）、線源の点、検出点の位置と建屋の中心からの水平距離。'
        + '計算の前に、入力が意図したとおりの形になっているかを確かめるのに使う。',
    },
    skyline_run: {
      title: 'SKYLINE で計算する',
      description: '入力を検査してから、計算をジョブとして始める。wait_seconds（既定 20 秒）のうちに終われば、結果をそのまま返す'
        + '（skyline_get_result と同じ形）。終わらなければ job_id を返すので、あとで skyline_get_result で結果を読む。'
        + '計算は数秒〜数分かかる（厚い屋根、遠い検出点、許容誤差の指定、区切りの多いスペクトルでは長くなる）。'
        + 'ここで与えたオプションは入力に書いた値より優先する。safety_factor と enclosure_floor は、利用者がはっきり'
        + '外すように求めたとき以外は指定しないこと。',
      params: {
        deck_yaml: '入力の文字列（YAML）。これか deck_path のどちらか一方を渡す。',
        deck_path: 'このコンピュータ上の入力ファイルのフルパス。これか deck_yaml のどちらか一方を渡す。',
        seed: '乱数の種（--seed）',
        angular_histories: 'エネルギー履歴 1 つあたりの角度履歴（--angular-histories）',
        energy_histories: 'スペクトルの区間 1 つあたりのエネルギー履歴（--energy-histories）',
        dose_types: '計算する線量の種類（--dose-types）。既定は入力の指定、なければ eff_AP と H10',
        room_order: '室内の反射で追う壁との相互作用の回数（--room-order）。確認済みの値は 8',
        safety_factor: '宣言された安全係数 F（--safety-factor）。false にするのは利用者が求めたときだけ。',
        enclosure_floor: '側壁に囲まれた線源に対する F の下限（--enclosure-floor）。false にするのは利用者が求めたときだけ。',
        tolerance: '統計誤差の許容値（相対値、例 0.05）。全検出点の合計がこれ以下になるまで回を重ねて平均する（--tol）',
        max_rounds: '許容誤差を指定したときの回の上限（--max-rounds、既定 20）',
        threads: '使うスレッド数（結果は変わらない。既定はサーバの設定、なければ全コア）',
        report_lang: '文字の報告ファイルの言語。"en" または "ja"（JSON の結果は常に英語）',
        wait_seconds: 'job_id を返す前に結果を待つ秒数（0〜120、既定 20）',
        label: 'ジョブを見分けるための短い名前',
      },
    },
    skyline_get_result: {
      title: 'SKYLINE のジョブの結果・状態',
      description: '計算ジョブの状態と、終わっていればその結果を返す。ケースごとの summary（検出点 × 線量の種類の合計・単位・'
        + '統計誤差）、使った設定とその出どころ、すべての警告（コードごとにまとめたもの）。detail を "detectors" にすると'
        + '内訳（非散乱線・散乱線、粒子・チャネル・成分・面ごと）を加え、"full" にすると結果の JSON 全体を返す。'
        + 'job_id を省くと、最近のジョブの一覧を返す。',
      params: {
        job_id: 'skyline_run が返した job_id（省くと最近のジョブの一覧）',
        detail: '"summary"（既定）、"detectors"（内訳を加える）、"full"（結果の JSON 全体）',
        case: 'このケースだけ（1 から数える）',
        detectors: 'これらの検出点だけ（名前）',
        dose_types: 'これらの線量の種類だけ',
        include_report: 'SKYLINE の文字の報告も返す（読んだり保存したりするため。数値は報告からではなく結果から取ること）',
      },
    },
    skyline_cancel_job: {
      title: 'SKYLINE のジョブを止める',
      description: '実行中または待機中の計算ジョブを止める。ジョブのファイルは、古いジョブを片付けるときまで残る。',
      params: { job_id: '止めるジョブ' },
    },
  },

  deckParams: {
    deck_yaml: '入力の文字列（YAML）。これか deck_path のどちらか一方を渡す。',
    deck_path: 'このコンピュータ上の入力ファイルのフルパス。これか deck_yaml のどちらか一方を渡す。',
  },

  next: {
    valid: 'skyline_geometry で形状を確かめてから、skyline_run で計算する。',
    invalid: '誤りを直して（skyline_get_input_guide や例題を参照）、もう一度検査する。',
    running: (s) => `計算はまだ続いている。約 ${s} 秒後に、この job_id で skyline_get_result を呼ぶ。`,
    queued: '別の計算が終わるのを待っている。あとで、この job_id で skyline_get_result を呼ぶ。',
  },
};
