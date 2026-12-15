# skyline-mcp

An MCP server for [SKYLINE](https://skyline.radiation-shield.com), a skyshine dose calculation program:
an AI can start from the examples, write an input deck, check it, look at its geometry, run the calculation and
read the result with its statistical errors and warnings. SKYLINE itself is not included; install it from its
web site and point `SKYLINE_EXE` at it. Tool descriptions are available in English and Japanese (`SKYLINE_MCP_LANG`).
stdio (`skyline-mcp`) and Streamable HTTP (`skyline-mcp-http`). MIT licence.

---

スカイシャイン線量の計算プログラム [SKYLINE](https://skyline.radiation-shield.com) を、AI が MCP のツールで使えるようにするサーバ。
AI が入力（YAML）を書き、検査し、形状を確かめ、計算して結果を読む。

SKYLINE 本体は同梱しない。サイトからダウンロードして手元に置いた SKYLINE を、このサーバが呼び出す。

## 必要なもの

- Node.js 18 以上
- SKYLINE（配布物を展開したフォルダ。実行ファイルの隣に `data/`・`examples/`・`schema/` があること）

## 設定（環境変数）

| 変数 | 内容 | 既定 |
|---|---|---|
| `SKYLINE_EXE` | SKYLINE の実行ファイルの場所 | PATH 上の `skyline` |
| `SKYLINE_DATA` | データの場所（SKYLINE に渡す） | SKYLINE の既定（実行ファイルの隣の `data`） |
| `SKYLINE_MCP_WORKDIR` | サーバの作業フォルダ | `<一時フォルダ>/skyline-mcp` |
| `SKYLINE_MCP_THREADS` | 計算の既定のスレッド数 | 全コア |
| `SKYLINE_MCP_EXAMPLES_DIR` | 例題のフォルダ | 実行ファイルの隣の `examples` |
| `SKYLINE_MCP_SCHEMA` | 入力の JSON スキーマ | 実行ファイルの隣の `schema/skyline_deck.schema.json` |
| `SKYLINE_MCP_ALLOW_PATHS` | `0` にすると、入力をファイルのパスで渡すことを禁じる（文字列だけ受け付ける） | `1` |
| `SKYLINE_MCP_LANG` | ツールの説明と入力の手引きの言語（`ja` / `en`） | `SKYLINE_LANG` が `ja` なら `ja`、ほかは `en` |
| `SKYLINE_MCP_CONCURRENCY` | 同時に動かす計算の数 | 1（SKYLINE が全コアを使うため） |
| `SKYLINE_MCP_RETENTION_DAYS` | 終わったジョブを消すまでの日数 | 7 |
| `SKYLINE_MCP_JOB_TIMEOUT_MIN` | 計算を打ち切るまでの分 | 720 |
| `SKYLINE_MCP_LOG` | `debug` / `info` / `warn` / `error` / `silent`（標準エラーに出す） | `info` |

## 入れ方

### Claude Desktop: 拡張（.mcpb）

1. `skyline-mcp-<版>.mcpb` をダブルクリックする（または Claude Desktop の画面にドラッグする。
   設定 → 拡張機能 → 詳細設定 → 「拡張機能をインストール」からも入れられる）。
2. 設定の画面で、SKYLINE を展開したフォルダの `skyline.exe` を選ぶ。言語（既定 `ja`）、データのフォルダ、スレッド数は省略できる。

Node.js は Claude Desktop に入っているので、別に入れなくてよい。.mcpb に SKYLINE 本体は入っていない。

### ほかの MCP クライアント: npm

`npx -y skyline-mcp` で起動する（Node.js 18 以上が要る）。クライアントの設定に起動コマンドと環境変数を書く。

Claude Desktop（`claude_desktop_config.json`）、Cursor（`.cursor/mcp.json`）など:

```json
{
  "mcpServers": {
    "skyline": {
      "command": "npx",
      "args": ["-y", "skyline-mcp"],
      "env": {
        "SKYLINE_EXE": "C:/skyline/skyline-1.0.0-windows-x64/skyline.exe",
        "SKYLINE_MCP_LANG": "ja"
      }
    }
  }
}
```

Claude Code:

```
claude mcp add skyline -e SKYLINE_EXE=C:/skyline/skyline-1.0.0-windows-x64/skyline.exe -e SKYLINE_MCP_LANG=ja -- npx -y skyline-mcp
```

VS Code（`.vscode/mcp.json`）は最上位のキーが `servers` で、中身は同じ形。

手元のリポジトリから動かすときは、`"command": "node", "args": ["<リポジトリ>/src/index.js"]` とする。

### HTTP（Streamable HTTP）

```
npx -y -p skyline-mcp skyline-mcp-http       # http://127.0.0.1:3940/mcp（この機械の中だけ）
```

セッションを持たない形で、応答は JSON。`GET /health` で死活を確かめられる。ジョブはすべての接続で共有する。

| 変数 | 内容 | 既定 |
|---|---|---|
| `SKYLINE_MCP_HTTP_HOST` | 待ち受けるアドレス | `127.0.0.1`（この機械の中だけ） |
| `SKYLINE_MCP_HTTP_PORT` | ポート | `3940` |
| `SKYLINE_MCP_HTTP_TOKEN` | 要求に付けるトークン（`Authorization: Bearer <token>`）。16 文字以上、32 文字以上の乱数を推奨 | なし |
| `SKYLINE_MCP_HTTP_ALLOWED_HOSTS` | 受け付ける Host 名（カンマ区切り。トンネルの公開名など） | ループバックの名前だけ |

- 外から届く設定（`127.0.0.1` 以外で待ち受ける、または外の Host 名を許す）では、トークンがないと起動しない。
  またそのときは、入力を文字列（`deck_yaml`）でだけ受け付ける（`deck_path` でサーバのファイルを読ませないため）。
- ブラウザからの要求（`Origin` 付き）は受け付けない。Host ヘッダを検査する（DNS rebinding 対策）。
- 結果のファイルはサーバの側に残る。報告の本文は `skyline_get_result` の `include_report: true`、結果の JSON 全体は `detail: "full"` で受け取れる。

## 配布物を作る

```
npm run build:mcpb                            # dist/skyline-mcp-<版>.mcpb
node scripts/check-mcpb.mjs dist/skyline-mcp-<版>.mcpb C:\...\skyline.exe
                                              # 入れたときと同じ手順で展開・起動して確かめる
npm run pack:npm                              # dist/skyline-mcp-<版>.tgz（npm に出す中身）
npm publish                                   # npm に公開（npm login のあとで）
```

`manifest.json`（.mcpb の説明書）と `package.json` の版はそろえる（テストで確かめている）。

## ツール

| ツール | 中身 |
|---|---|
| `skyline_info` | SKYLINE とデータが見つかるか、版、このサーバの設定 |
| `skyline_get_input_guide` | 入力の書き方の要点。`include_schema: true` で JSON スキーマも |
| `skyline_list_examples` / `skyline_get_example` | 配布物の例題の一覧と中身 |
| `skyline_validate` | 入力の検査（計算しない）。誤りはコード・行・列つき |
| `skyline_get_source_spectrum` | 代表的な線源スペクトル（出典と注意つき、入力にそのまま書ける形） |
| `skyline_geometry` | 入力が表す形状（建屋の内のり m、面ごとの材料と厚さ cm、区切り、線源、検出点） |
| `skyline_run` | 入力を検査してから計算をジョブで始める。`wait_seconds`（既定 20 秒）のうちに終われば結果をそのまま返す |
| `skyline_get_result` | ジョブの状態と結果（summary・設定・警告。`detail` で内訳や JSON 全体、`include_report` で報告の本文）。`job_id` を省くとジョブの一覧 |
| `skyline_cancel_job` | 実行中・待機中のジョブを止める |

入力は `deck_yaml`（文字列）か `deck_path`（ファイルのパス）のどちらか一方で渡す。
ジョブのファイル（入力・報告・結果の JSON・標準エラー）は `<作業フォルダ>/jobs/<job_id>/` に残り、保存期間を過ぎると消える。
クライアントが終わると、実行中の計算も止める（次に起動したとき、そのジョブは失敗として扱う）。

## テスト

```
npm test                                     # SKYLINE なしで（代わりの小さなプログラムを使う）
set SKYLINE_EXE=C:\...\skyline.exe
npm run test:real                            # 実物の SKYLINE で（stdio 経由）
npm run test:examples                        # 例題 13 件を計算し、サイトの例題集の値と照合（数分）
```

設計は [docs/DESIGN.md](docs/DESIGN.md)。

## 使用許諾

このサーバは MIT License（[LICENSE](LICENSE)）。SKYLINE 本体（実行ファイルとデータ）はこのパッケージに含まれず、SKYLINE 自身の使用許諾に従う。
