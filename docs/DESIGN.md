# 設計

2026-12-15。SKYLINE リポジトリの `docs/MCP_SERVER_HANDOFF.md` を受け、利用者と決めたこと（「推奨に従う」）を記す。

## 決めたこと

- リポジトリは `Hirao-Y/skyline_mcp`。npm の名前は `skyline-mcp`。使用許諾は MIT（利用者の決定 2026-12-15）。npm に公開する。
  .mcpb は SKYLINE のサイトのダウンロードページに CLI と並べて置く（同日決定）。
- SKYLINE の実行ファイル・データは同梱しない。利用者がサイトから入れた SKYLINE を呼び出す。
- 技術は poker-mcp にそろえる: Node.js 18 以上、ESM、`@modelcontextprotocol/sdk`、`zod`。
  通信路（stdio、のちに HTTP）とツールの処理を分け、ツールはすべて `src/server.js` の `createServer()` で登録する。
- poker-mcp と変えたところ:
  1. **入力を部品から組み立てるツールは作らない。** poker-mcp は作業中の YAML を変更案と確定の 2 段で編集するが、
     SKYLINE の入力は短いので、AI が全文を書き、スキーマ・例題・検査・形状で確かめるほうが速い。必要になったら考える。
  2. **SDK の `McpServer.registerTool` と zod を使い、結果は構造化した JSON（`structuredContent`）でも返す。**
     テキストにも同じ JSON を入れる（構造化を読まないクライアントのため）。
  3. **入力は文字列で受け、作業フォルダに書いてから渡す。** パスでの指定は `SKYLINE_MCP_ALLOW_PATHS=0` で禁じられる
     （HTTP で他人に使わせるとき、サーバ上の任意のファイルを読ませないため）。
  4. **計算は常にジョブにする**（第 2 段階）。`skyline_run` は `wait_seconds`（既定 20 秒）の間に終われば結果をそのまま返し、
     終わらなければ `job_id` を返す。同時に動かすジョブは既定 1（CLI が全コアを使うため）。
  5. ログは標準エラーだけ（標準出力は MCP の通信に使う）。winston は使わない。
  6. テストは Node 組み込みの `node:test`。SKYLINE の代わりの小さなプログラム（`test/fixtures/install/fake-skyline.mjs`）で、
     本物なしでも回る。本物でのテストは `npm run test:real`。
- 配布は npm（`npx skyline-mcp`、どの MCP クライアントでも使える）と、Claude Desktop 向けの .mcpb（設定画面で
  skyline.exe の場所を選ぶだけ）。.mcpb にも SKYLINE は入れない。
- AI に返す文（ツールの説明、引数の説明、サーバの指示、入力の手引き）は日本語と英語の両方を持ち、
  `SKYLINE_MCP_LANG`（`ja` / `en`）で選ぶ（利用者の指示 2026-12-15）。`src/text/` に置き、両方の項目がそろっていることをテストで確かめる。
  エラーのコードと内容は英語のまま（コードは変わらない）。結果の JSON（`skyline.result`）は SKYLINE が英語で出す。

## CLI の呼び方

- `spawn`、シェルを通さない、引数は配列。
- 検査は `--validate --error-format json --lang en`。終了コード 0 = 正しい、2 = 入力の誤り（`DECK_ERROR`、行・列つき）、
  1 = コマンド行・データの誤り、3 = 出力が書けない。1 と 3 はツールのエラーとして返す。
- 形状は `--validate --out-scene-json scene.json`。ケースが複数なら `scene_1.json`, `scene_2.json` …。
  中身は WEB アプリの描画用でフィート単位なので、m（長さ）と cm（壁の厚さ）に直して返す。
- データの有無は `--data-info`（隠しオプション、1 行 `data <版> <pack|directory>`）。データがないと版が `?` になる。
  `--validate` はデータなしでも通るので、データの確認には使えない。
- `--part-*` などの隠しオプションはツールに出さない。

## 段階

1. 骨組み、`skyline_info`、`skyline_get_input_guide`、`skyline_list_examples`、`skyline_get_example`、
   `skyline_validate`、`skyline_geometry`。（済）
2. ジョブ: `skyline_run`、`skyline_get_result`（状態の確認とジョブの一覧を兼ねる）、`skyline_cancel_job`。
   代表的な線源スペクトル `skyline_get_source_spectrum`。日本語の説明。例題 01〜13 をサイトの例題集の値と照合するテスト。（済）
3. 配布: .mcpb、npm、README の整備。（済）
4. HTTP（poker-mcp の `mcp_server_http.js` と同じ形）。（済）

## ジョブ（第 2 段階）

- `skyline_run` は、まず `--validate` で検査し、誤りがあればジョブを作らずに誤りを返す。
- 正しければ入力をジョブのフォルダ（`<作業フォルダ>/jobs/<job_id>/deck.yaml`）に写して並べる。
  SKYLINE は `deck.yaml --out report.txt --out-json result.json --error-format json` と、与えられたオプションで動かす。
  オプションは与えられたものだけを渡す（入力に書いた値を、指定のないオプションで上書きしない）。報告の言語は `report_lang`、なければサーバの言語。
- `wait_seconds`（既定 20 秒、上限 120 秒）のうちに終われば、結果をそのまま返す。終わらなければ `job_id` と、いつ見に来ればよいかを返す。
  SKYLINE は計算中に進み具合を出さないので、状態は経過時間だけ。
- 同時に動かすのは既定 1 件。残りは待ち行列。`job.json` に状態を残し、再起動時に実行中だったものは `INTERRUPTED_BY_RESTART` で失敗、
  待機中だったものは並べ直す。保存期間（既定 7 日）を過ぎた終わったジョブは消す。打ち切りは既定 720 分。
- MCP クライアントが終わったら、実行中の SKYLINE を止める（全コアを使ったまま残さないため）。
- 結果（`skyline_get_result`）:
  - 既定はケースごとの `summary`（検出点 × 線量の種類）、`model`、`monte_carlo`、設定とその出どころ、`how_to_read`。
  - 警告は省略しない。コード・重さ・ケース・内容が同じものを 1 つにまとめ、該当する検出点と線量の種類を並べる（件数つき）。重いものから。
  - `attention`: 数値と一緒に必ず伝えるべきもの（`SAFETY_FACTOR_OFF`、`ENCLOSURE_FLOOR_OFF`、`ROOM_ORDER_NOT_VERIFIED`、`REFLECTION_OFF`、
    `WALL_THINNER_THAN_DATA`、`TOLERANCE_NOT_MET`、および重さ serious のもの）。
  - `detail: "detectors"` で検出点ごとの内訳（非散乱線・散乱線、粒子・チャネル・成分・面）と `legend`。`detail: "full"` で結果の JSON 全体。
  - `case`・`detectors`・`dose_types` で絞れる。文字の報告は読まない（書式は変わりうる）。
- JobManager はサーバの処理ごとに 1 つ（`createContext()`）。HTTP ではリクエストごとに `createServer({ ctx })` で
  プロトコル側だけを作り、同じ context（設定と JobManager）を共有する。

## 配布（第 3 段階）

- .mcpb: `manifest.json`（manifest_version 0.3）。`npm run build:mcpb` が `build/mcpb/` に server 一式と本番用の依存だけを集め、
  `mcpb validate` と `mcpb pack` で `dist/skyline-mcp-<版>.mcpb` を作る。SKYLINE の実行ファイルやデータが紛れ込んでいたら作らない。
- 利用者の設定（`user_config`）: `skyline_exe`（必須、ファイル）、`skyline_data`（任意、フォルダ）、`language`（既定 ja）、`threads`（任意）。
  環境変数として server に渡す。空の任意設定は、クライアントによっては `${user_config.x}` のまま渡されるので、その形は「未設定」とみなす。
- 対応する OS は win32 と linux（SKYLINE の配布物があるもの）。
- `scripts/check-mcpb.mjs`: 作った .mcpb を展開し、Claude Desktop と同じ処理（`@anthropic-ai/mcpb` の `getMcpConfigForManifest`）で
  起動コマンドを作り、起動してツールを呼ぶ。
- npm: `files` は `src/`、`manifest.json`、`README.md`、`LICENSE`。`bin` は `skyline-mcp`（stdio）と `skyline-mcp-http`。

## HTTP（第 4 段階）

- `src/http.js`（入口）、`src/http/server.js`、`src/http/config.js`。poker-mcp と同じく、セッションを持たない Streamable HTTP で、
  POST /mcp ごとにプロトコル側を作って捨てる。応答は JSON（`enableJsonResponse`）。GET /health は認証なし（名前・版・ジョブの数）。
- 既定は 127.0.0.1:3940（poker-mcp は 3939）。外から届く設定ではトークン（16 文字以上）が必須で、ないと起動しない。
  トークンはハッシュどうしを時間一定で比べる。Host ヘッダを検査し、Origin 付き（ブラウザ）の要求は断る。本文は 4 MB まで。
- 外から届く設定では `deck_path` を受け付けない（`SKYLINE_MCP_ALLOW_PATHS` に関わらず）。
- `skyline_run` は最大 120 秒待つので、HTTP の要求の時間切れは切ってある（`requestTimeout = 0`）。
- 結果のファイルはサーバ側に残るので、離れたクライアントのために `skyline_get_result` に `include_report`（報告の本文、200 kB まで）を加えた。
