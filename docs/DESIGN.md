# 設計

2026-12-15。SKYLINE リポジトリの `docs/MCP_SERVER_HANDOFF.md` を受け、利用者と決めたこと（「推奨に従う」）を記す。

## 決めたこと

- リポジトリは `Hirao-Y/skyline_mcp`（当面は非公開）。npm の名前は `skyline-mcp`。
  公開と使用許諾は SKYLINE の公開に合わせて利用者が決める（推奨は MIT。SKYLINE のコードもデータも含まないため）。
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
- AI に返す文（ツールの説明、入力の手引き）は英語。結果の JSON（`skyline.result`）が英語なので合わせた。
  結果を説明するときの日本語の用語（スカイシャイン線・直接線・直達線・非散乱線）は手引きに載せた。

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
2. ジョブ: `skyline_run`、`skyline_get_result`（状態の確認を兼ねる）、`skyline_cancel_job`。
   投入した入力をジョブのフォルダに写す、状態を `job.json` に残す、再起動時に実行中だったものは失敗にする、保存期間を過ぎたら消す
   （poker-mcp の JobManager と同じ）。結果は既定で `summary` と `warnings`、内訳は引数で。警告は省略しない。
   例題 01〜13 をサイトの例題集の値と照合するテスト。代表的な線源スペクトルを出すツール。
3. 配布: .mcpb、npm、README の整備。
4. HTTP（必要になったら。poker-mcp の `mcp_server_http.js` と同じ形）。
