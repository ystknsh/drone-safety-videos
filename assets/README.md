# assets — 動画をまたいで使う 3D の部品

three.js r147（CDN から読む、グローバルの `THREE`）で描く部品。単位はメートル、+y が上。どの場面も、時刻 `t = frame / fps` だけから描く（`Date.now()`・`Math.random()`・前のコマを引き継ぐ物理は使わない。乱数は `rnd(n)`）。

このフォルダの中だけで完結させてある。別の repo で使いたくなったら、フォルダごと切り出せる。

## 部品（`three/`）

| ファイル | 中身 | 主な使い方 |
|---|---|---|
| `kit.js` | 舞台（描画・光・影・霧・カメラ）、時刻の関数、色の役割、HTML の札を 3D の位置に貼る関数、矢印付きの札 | `makeStage('gl')`、`orbit(stage, 注視点, 距離, 方位°, 仰角°)`、`pinLabel(stage, 要素id, 位置)`、`pinCallout(stage, 要素id, 位置, { dx, dy })`（札の手前に `<要素id>Arrow` の `.arrow` を置く）、`seg` / `easeIO` / `lerp` |
| `ground.js` | 地面と格子、寸法線、地面の輪（危険範囲・立ち位置） | `makeGround()`、`makeDimension().set(a, b)`（`.length` で長さ）、`makeZone(半径, 色)` |
| `drone.js` | 4 枚プロペラの汎用機（特定の製品に似せない）。対角 0.9 m | `makeDrone({ guards })`、`setSpin(回転数, 速さ0..1)`、`setGuards(on)`、`setBroken(i, on)` と `.fragment`（折れた先。`bladeMatrix(i)` を与えると折れる前の位置に重なる）、`skidPoint(側, 0..1)` / `armPoint(i, 0..1)`（掴む位置。機体の座標）、`toWorld(点)`、`.battery`、`.landedHeight_m` |
| `dummy.js` | 衝突試験用のダミー人形（身長約 1.9 m、+z を向く） | `makeDummy()`、`pose({ 関節: [x, y, z]° })`、`blendPose(a, b, k)`、`reach('R', 目標の位置)`（腕の IK。`pose` の後に呼ぶ。肩・肘を上書きし、手首はまっすぐにする）、`hit(部位, 0..1)`、`worldOf(部位)`、`selfContacts(dummy)` |
| `vehicle.js` | 乗用車（特定の車種に似せない。箱の組み合わせ）。長さ 4.4 m、幅 1.8 m、屋根 1.45 m | `makeCar()` → `{ group, roofHeight_m, sideZ_m(±1) }`。車体と客室は当たり判定（箱）を持つ |
| `contact.js` | 接触判定（物理エンジンは使わない） | `collidersOf(root)`、`penetrations(a, b)`、`hazardContacts(体, 機体)`、`nearestHazard(体, 機体)`、`findFirstContact(...)` |
| `scene.js` | 場面の決まりごと（`SCENE`）と、mulmocast が呼ぶ `render()` | 下の「場面の書き方」 |

- **色の役割は全動画で固定**（`COLORS`）: 赤 `danger` = 危険・当たった所、緑 `safe` = 正しい手順、灰 = それ以外
- **プロペラの回転**: `setSpin` には回転の累計（`spinTurns(t, { from, to, t0, t1 })`）と速さ（`spinLevel(t, 同じ指定)`）を渡す。速さが変わる場面でも角度が飛ばない。羽根は目で追える速さ（ストロボで止まって見える感じ）で回し、回転面は薄い円で見せる
- **けがの見せ方**: 傷は描かず、`hit('handR', k)` で部位を赤く光らせ、何が起きたかは事故報告の文言で示す
- **関節の名前**: `spine` `neck` `shoulderL/R` `elbowL/R` `wristL/R` `hipL/R` `kneeL/R`。L は人形の左（+x 側）
- **部位の名前**（`hit` / `worldOf`）: `head` `torso` `pelvis` `upperArmL/R` `forearmL/R` `handL/R` `thighL/R` `shinL/R`
- **まだ無いもの**: バッテリーの膨張・煙・発火（落下後の発火の動画を作るときに足す）。プロペラガードの当たり判定（ガードは表示だけで、手を止めない）

## 接触判定（`contact.js`）

部品ごとに単純な形（カプセル・箱・回転面の円盤）を `userData.collider` に持たせ、毎コマその間の距離を計算する。物理エンジンを使わないので、どのコマも時刻だけから同じ絵になる。

- **固いもの**（機体の胴・アーム・モーター・脚、人形の各部）: 触れるのは良いが、3 mm より深く重なったら「めり込み」＝作りの誤り
- **危険なもの**（回転中のプロペラの回転面）: 体の部位が入ったら「接触」＝見せたい出来事。最初に入った部位と時刻を書き出し前に計算で求め、`world.firstContact` に入れる。赤く光らせる・札を出すのはその時刻から。回転面は羽根の先端と厚みをすべて含む大きさにしてある。止まっているプロペラ（`setSpin(…, 0)`）には回転面が無く、接触にならない（止まった羽根そのものの当たり判定は持っていない）
- **最初の接触の求め方**: 体と回転面の隙間を測り、「どの部品も速さの上限（既定 8 m/s。場面ごとに `SCENE.maxSpeed_mps` で変えられる）を超えない」前提で、隙間が詰まりうる時間だけ時刻を進める。こうすると、一瞬かすめるだけの接触も飛ばさない。ただし、深さ 1.6 mm より浅いかすめは見逃すことがある。また、手が回転面の中にあるときにプロペラが回り始めると、検出が最大 1/120 秒遅れる。速さの上限を守っているかは検査スクリプトが 1/960 秒ごとに確かめる
- **形の組み合わせ**: カプセルとは何とでも測れる。箱どうしは分離軸で測る。箱と回転面は回転面を外接する四角柱として測るので、接触が少し早めに出ることはあっても遅れることはない。回転面どうしは扱わない（エラーで止まる）
- 位置・大きさ・距離が NaN になったり、扱えない形・縮尺が来たりしたら、黙って通さずエラーで止まる。扱えない縮尺は、太さの方向で縦横比が違うものと、軸の方向にだけ伸ばしたカプセル。伸ばした頭のように、伸ばした形を包むと確かめたものは `stretchChecked: true` で通す
- **手は 1 本のカプセルで近似している**ので、棒やアームを握ると必ず重なる。握る場面では、手が握る位置の近くにある間だけその組み合わせを許す（`SCENE.allowed`）
- **プロペラは脚から 0.28 m 上にある**ので、下から着陸脚を掴むだけでは手は回転面に入らない。手が入るのは、胴やアームを掴みにいったとき

## 場面の書き方（`scene.js`）

場面のファイルは `SCENE` を定義する。`build(root)` で物を置き、`update(world, t)` で時刻 t の状態にし、`view(stage, world, t)` でカメラと札を決める。あわせて、検査に使う 4 つを書く。

- `solids(world)`: めり込んではいけない組み合わせ
- `hazards(world)`: 最初の接触を求める組み合わせ（体と機体）
- `checks(world, t)`: その場面だけの検査（腕が胴に入っていない、握った手が離れていない など）
- `allowed(world, t)`: 意図した重なり（握り）

`build` と `update` は DOM も描画も使わない。そのため node でも動き、`scripts/check-scenes.mjs` が全コマを検査できる。

```sh
yarn install                      # 初回だけ（node で three.js を読むため）
node scripts/check-scenes.mjs     # めり込み・場面ごとの検査・速さの上限・エラー。問題があれば exit 1。最初の接触の部位と時刻も出る
```

`scripts/build-preview.mjs` はこの検査を先に走らせ、落ちたら台本を書き出さない。

場面の関数は、全部品と同じ名前空間に置かれる。部品の関数と同じ名前を付けると、黙って上書きする（`poseDummy` で一度起きた）。場面の関数には `animate〜` `show〜` のような名前を付ける。

## 見た目を確かめる（`preview/`）

ナレーションの無い 4 場面（機体・機体の状態・ダミー人形・接触の判定）を書き出す。読み上げを生成しないので API の費用はかからない。

```sh
node scripts/build-preview.mjs
npx mulmocast@latest movie assets/preview/preview.json -o output/preview
```

場面は `preview/scenes/<id>.js`。1 行目の `// html: ...` が canvas の上に重ねる HTML、`common.html` が全場面の共通の書体と CSS。場面の一覧と部品の読み込み順は `scripts/preview-config.mjs`。

## three.js を書き出すときの注意（mulmocast で確かめたもの）

- 描画は `preserveDrawingBuffer: true`、`alpha: false` の canvas に直接描く（`makeStage` がそうしてある）
- 素材のファイルを読むときは、HTML の `src` 属性に書く。JavaScript の文字列の相対パスは解決されない
- 詳しい落とし穴の一覧は mulmo-presentations の `samples/opus55-motion/README.md`（6 節・10 節）
