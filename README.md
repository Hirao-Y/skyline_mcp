# skyline-mcp

スカイシャイン線量の計算プログラム [SKYLINE](https://skyline.radiation-shield.com) を、AI が MCP のツールで使えるようにするサーバ。
AI が入力（YAML）を書き、検査し、形状を確かめ、計算する（計算は第 2 段階で追加）。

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
| `SKYLINE_MCP_LOG` | `debug` / `info` / `warn` / `error` / `silent`（標準エラーに出す） | `info` |

## Claude Desktop での設定例

`claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "skyline": {
      "command": "node",
      "args": ["C:/Users/yoshi/Desktop/skyline_mcp/src/index.js"],
      "env": { "SKYLINE_EXE": "C:/skyline/skyline-1.0.0-windows-x64/skyline.exe" }
    }
  }
}
```

他の MCP クライアント（Claude Code、VS Code、Cursor など）でも、起動コマンドと環境変数の書き方は同じ。

## ツール

| ツール | 中身 |
|---|---|
| `skyline_info` | SKYLINE とデータが見つかるか、版、このサーバの設定 |
| `skyline_get_input_guide` | 入力の書き方の要点。`include_schema: true` で JSON スキーマも |
| `skyline_list_examples` / `skyline_get_example` | 配布物の例題の一覧と中身 |
| `skyline_validate` | 入力の検査（計算しない）。誤りはコード・行・列つき |
| `skyline_geometry` | 入力が表す形状（建屋の内のり m、面ごとの材料と厚さ cm、区切り、線源、検出点） |

入力は `deck_yaml`（文字列）か `deck_path`（ファイルのパス）のどちらか一方で渡す。

## テスト

```
npm test                                     # SKYLINE なしで（代わりの小さなプログラムを使う）
set SKYLINE_EXE=C:\...\skyline.exe
npm run test:real                            # 実物の SKYLINE で（stdio 経由）
```

設計と今後の予定は [docs/DESIGN.md](docs/DESIGN.md)。
