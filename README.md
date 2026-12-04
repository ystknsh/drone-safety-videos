# drone-safety-videos

小型無人航空機（ドローン）の安全講習動画を、MulmoScript（mulmocast）と three.js で作るリポジトリ。「この手順を省くと、こうなる」を、実際の事故報告をもとに再現する。

## 方針

- **見た目は事故調査の再現 CG。** 灰色の地面、白い機体、時刻と寸法線。人は衝突試験用のダミー人形で描き、けがは当たった部位を赤く光らせて示す。傷口や血は描かない
- **1 本の構成は「再現 → スローで分解 → 正しい手順」。** 最後は必ず、同じ場面を正しい手順でやり直して終える
- **台本には確かめた事実だけを書く。** 事故の経緯・けがの程度は公開された事故報告（運輸安全委員会、NTSB など）から取り、出典を画面と動画ごとのメモに残す。けがをした人の名前は書かない
- **横長（16:9）。** 試作は 1280×720、仕上げは 1920×1080
- 読み上げは Gemini TTS（`gemini-3.8-flash-tts`）

## 置き場所

必要なもの: Node 24、yarn、ffmpeg（mulmocast は `npx mulmocast@latest` で使う）。初回に `yarn install`（場面の検査が node で three.js を読む）。読み上げを作るときは `.env` に `GEMINI_API_KEY`、BGM を作るときは `ELEVENLABS_API_KEY`。

- `assets/` … 動画をまたいで使う 3D の部品（機体・ダミー人形・車・地面と計測の表示）。使い方と、見た目を確かめる動画の書き出し方は `assets/README.md`。フォルダの中で完結させ、あとで切り出せる形にしてある
- `scripts/` … 台本（MulmoScript）を書き出すスクリプトと、場面の検査（めり込み・接触）
- `videos/<動画名>/` … 動画ごとの設定（`video.mjs`: 場面・ナレーション・長さ）、場面（`scenes/`）、書き出した台本（`<動画名>.json`）、出典のメモ（`README.md`）

## 動画の作り方

```sh
node scripts/make-bgm.mjs 01-hand-grab                             # BGM を作る（初回と、曲を変えるときだけ）
node scripts/build-video.mjs 01-hand-grab                          # 場面を検査してから台本を書き出す
npx mulmocast@latest movie videos/01-hand-grab/01-hand-grab.json -o output/01-hand-grab
```

- 3D の場面は `scenes/<場面>.js`（`SCENE` を定義する。書き方は `assets/README.md`）、図や文字だけの場面は HTML で `render()` を定義する。`video.mjs` の `kind` が `three` / `html` を分ける。2 つの場面で共有する図の部品は `scenes/` に別ファイルで置き、場面の 1 行目に `<!--include:ファイル名-->` と書くと、台本の書き出しで差し込まれる
- 場面の長さは、ナレーションの音声を作ってから実測で決める。音声は mulmocast が `output/` に作る。動きの時刻は、文の切れ目（音声の無音区間）に合わせて秒で書く
- 確かめるだけなら `--silent`（読み上げなし）や `--only 場面,場面`（一部だけ）を付ける。台本は `output/01-hand-grab-draft.json` に書かれ、動画の台本は変わらない
- BGM は ElevenLabs の音楽生成で作る。指示文（`video.mjs` の `bgm.prompt`）だけを Git に入れ、曲は `output/bgm/<動画名>.mp3` に置く。台本の書き出しは、曲が無ければ止まる（mulmocast が既定の曲を勝手に敷くのを防ぐため）。音量 `bgm.volume` は、声との差を測って決める
- `output/` … 生成物。Git には入れない

## 入れないもの

- `.env`（API キー）
- 生成物（mp4・読み上げの音声・BGM・書き出したコマ）
- 再配布してよいか確かめていない素材（BGM・効果音など）
