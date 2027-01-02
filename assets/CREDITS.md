# 素材の出所と商用利用の記録

アプリに入っている画像・音の出所と、商用で使えるかの記録です。2026-12-20（日本時間）に、リポジトリの中身と履歴、各サービスの規約を見て書きました。
外部ライブラリとフォントのライセンスはアプリ内の「このアプリについて」（src/app/about.tsx）にあります。

素材を足したり差し替えたりしたら、この表にも書き足してください。

## ガチャの背景・質感・効果音（自社制作）

| ファイル | 中身 | 出所 | 商用利用 |
|---|---|---|---|
| assets/gacha/bg.jpg | ガチャ画面の背景（900×1500） | 自社制作 | できる |
| assets/gacha/cardbg.jpg | カードの背景（450×630） | 自社制作 | できる |
| assets/gacha/fabric.png | 祭壇・痛バの布の質感（96×96、くり返し） | 自社制作 | できる |
| assets/gacha/stage-*.jpg（10枚） | 祭壇ステージを選ぶときの小さな見本（360×270） | 自社制作（アプリの3Dをそのまま写した絵） | できる |
| assets/gacha/reveal.wav | カードが出る音（1.0秒） | 自社制作 | できる |
| assets/gacha/flip.wav | カードをめくる音（0.12秒） | 自社制作 | できる |

- 2026-12-18 にガチャを作ったとき（コミット 97e6580）、Claude がプログラムで描いた画像と、プログラムで合成した音です。外部の素材サイト・素材集・AI画像生成サービスは使っていません。
- 作ったときのスクリプトはリポジトリに残っていません。音はどれもモノラル・22,050Hz・16bit で、長さが 0.12秒・1.0秒・1.2秒・1.4秒・2.0秒ちょうどです（録音ではなく合成した音の特徴）。画像にも撮影機器や生成サービスの情報は入っていません。
- 2026-12-19、オーナーがこれらを自社制作として扱うと決めました。

## 動く3Dのアイテム（自社制作）

| ファイル | 中身 | 出所 | 商用利用 |
|---|---|---|---|
| assets/item3d/*.webp・*.png | SSR・URの背景・エフェクト・フレーム・スタンプ・お部屋・インテリアの、立体の絵（止まった絵と、コマを並べた動く絵） | 自社制作 | できる |

- 2026-12-27 に、scripts/item3d のプログラム（形づくり kit.py・scenes.py・objects.py・frames.py・backs.py・effects.py・rooms.py と、光の計算 trace.c）で描いた絵です。形・材質・光・星空・雲はすべて計算で作り、外部の3Dモデル・テクスチャ・HDR・素材集・AI画像生成サービスは使っていません。st-ryusei だけは、透明な板の中に、このアプリの公式キャラクターの絵（assets/chara/ryusei_sticker.png。出所は上の龍青の行）をそのまま入れています。
- 描くのに使った道具は numpy（BSD-3-Clause）・Pillow（MIT-CMU）・gcc で、アプリには入っていません。
- スタンプ「龍青」だけは、下の公式キャラクターの絵（assets/chara/ryusei_sticker.png）を、自作の透明な板と台座に入れて描いています。絵そのものは変えていません。
- お部屋「桜のお部屋」「蒼夜の部屋」「ステージ」の飾りは、アプリの中で src/components/room3d-parts の sakura.tsx・ryusei.tsx・stage.tsx が作る形です。

## 推しのグッズの立体の絵（自社制作）

| ファイル | 中身 | 出所 | 商用利用 |
|---|---|---|---|
| assets/goods3d/*.webp・*.png | トレカ・缶バッジ・チェキ・うちわ・デコシール・お誕生日カード・記念日カード・ショップの色違いの、ふち・飾り・つや・後ろの絵（推しの写真は入っていない） | 自社制作 | できる |

- 2026-12-28 に、scripts/item3d/goods.py（形づくりと光の計算は上の「動く3Dのアイテム」と同じ kit.py・trace.c）で描いた絵です。形・材質・光はすべて計算で作り、外部の3Dモデル・テクスチャ・素材集・AI画像生成サービスは使っていません。
- うちわの文字は、前からアプリに入っている文字の画像 assets/gacha3d/u_*.png（Mochiy Pop One、SIL Open Font License 1.1）を立体にした物です。

## 公式キャラクター「水ノ都 龍青」の画像（AI生成・Leonardo 無料プラン）

| ファイル | 中身 |
|---|---|
| assets/chara/ryusei_icon.jpg | アイコン（640×640） |
| assets/chara/ryusei_upper.jpg | 上半身（720×720） |
| assets/chara/ryusei_wallpaper.jpg | 壁紙（786×1704） |
| assets/chara/ryusei_chibi.png | ちびキャラ（透過、463×700） |
| assets/chara/ryusei_sticker.png | ステッカー（透過、351×520） |

- オーナーが Leonardo.Ai の無料プランで作った画像です（2026-12-18 オーナー回答）。
- Leonardo の利用規約（2026-12-04 更新版、https://leonardo.ai/terms-of-service ）では、無料プランで作った画像（Free Generation）は次のとおりです。
  - 持ち主は Leonardo（8.4条）。
  - 作った人には、期限なし・世界中・使用料なし・独占ではない利用許可があり、商用を含むあらゆる合法な目的で使い、複製・加工・配布できる（8.4条）。
  - 公開設定の画像は、Leonardo の他の利用者も使える。Leonardo 自身も学習や商用に使える（8.5条・8.7条）。
  - AI生成であることを示す来歴情報（メタデータ・透かしなど）を消したり変えたりしない（5.2条(i)）。人が描いたものだと誤解させない（5.2条(j)）。
- アプリ内の5点には、Leonardo の来歴情報は入っていません（元の画像に入っていたかは不明）。
- 有料プランで作った画像なら持ち主は作った人になります（8.3条）が、龍青は無料プランなので当てはまりません。

## アプリのアイコン・起動画面

| ファイル | 中身 |
|---|---|
| assets/images/icon.png | アイコン（1024×1024。青地にハートのペンライト） |
| assets/images/splash-logo.png | 起動画面の横長ロゴ「推し日和」 |

- 2026-12-20 に、オーナーが送った画像に差し替えました（コミット 173fcbb）。
- 出所: オーナーが ChatGPT Pro（OpenAI）で生成した画像です（2026-12-21 オーナー回答。ロゴは「ロゴ作成はチャットGPTpro」、アイコンは「はい、ChatGPT Pro」）。起動画面のロゴは、オーナーが送った横長ロゴ（Oshibiyori_Logo.png・同じ絵のSVG）の余白を詰めて縮めたものです。
- 商用利用: できる。OpenAI の利用規約（2026-01-01 施行版、https://openai.com/policies/terms-of-use/ 「Content」の項）では、利用者が出力（Output）の持ち主で、OpenAI は出力についての権利をすべて利用者に譲るとしています。有料・無料の区別はなく、ChatGPT Pro（個人向け）にも当てはまります。EEA・スイス・英国の利用者は別の規約です。
- 気をつけること（同じ規約）: 出力はほかの利用者と似ることがあり、他人の出力までは自分のものになりません。AI生成のものを人が描いたものだと偽らない。
- オーナーから受け取った画像には、AI生成を示す来歴情報（C2PA など）は入っていませんでした。横長ロゴのPNGは Inkscape で書き出したものです。
- 同じアイコンを審査準備用サイトの icon-256.png・favicon.png にも使っています（2026-12-20）。
- 以前のアイコン（ピンクのグラデーションにハートのカレンダー、2026-12-09 のコミット 15f6363）は作り方の記録がないまま差し替わりました。

## マイ祭壇・痛バの3Dの文字（自社制作）

| ファイル | 中身 |
|---|---|
| assets/gacha3d/*.png（29枚） | 3Dのうちわ・チェキ・レア度の札・タグなどの文字（白い文字と白いフチの透過PNG。色はアプリで付ける） |

- 出所: 自社制作。アプリに同梱している OFL フォント Mochiy Pop One、Hachi Maru Pop、Dela Gothic One、Zen Maru Gothic、Yusei Magic から作成（2026-12-21）。作り方は scripts/gen-gacha3d-text.py（文字の一覧も同じファイル）。
- 商用利用: できる。SIL Open Font License 1.1 は、フォントで作った文字の画像の利用・配布を制限していない（フォントそのものの販売だけが不可）。
- 3Dのそのほかの見た目（形・材質・光・きらめき・映り込みの部屋）はコードで作っている。映り込みは three.js 付属の RoomEnvironment（MIT）。

## ガチャ景品の光の画像（自社制作）

| ファイル | 中身 |
|---|---|
| assets/gacha/glow.png | 外へ溶ける丸い光（256×256、白の透過PNG。色はアプリで付ける） |
| assets/gacha/ray.png | 下へ消える光の筋（64×512、白の透過PNG。色はアプリで付ける） |

- 出所: 自社制作（2026-12-25）。外部の素材・フォント・AIは使わず、計算だけで作った画像。作り方は scripts/gen-gacha-light.py（Pillow で実行すると、同梱の画像とバイト単位で同じものができる）。
- 商用利用: できる（自社の著作物）。
- 景品の額縁・展示台・きらめき・カード裏など、そのほかのガチャ景品の見た目はコードで描いている。

## 3Dの開封演出の絵と効果音（自社制作）

| ファイル | 中身 |
|---|---|
| assets/gacha3d/open-back.png・open-back-bump.png | カードの裏の箔押しの線と、その盛り上がりの向き（640×896） |
| assets/gacha/open-one-0〜3.wav・open-ten-2・3.wav、open-turn.wav・open-shine.wav・open-sweep.wav | 開封の始まりから終わりまでの曲（1回はレア度ごとに4つ、10回は2つ）と、めくる音・きらめき・まとめてめくる音・大きいカードの溜めの音（open-tease・open-tease-brisk）・虹に変わる音（open-rise）（32,000Hz・16bit・モノラル） |

- 出所: 自社制作（2026-12-27、音は2027-01-01に2回作り直し）。外部の素材・フォント・録音・AI生成サービスは使わず、計算だけで作った。作り方は scripts/gen-gacha-open-art.py と scripts/gen-gacha-open-sound.py。
- 商用利用: できる（自社の著作物）。
- 舞台・ペンライト・結晶・銀テープ・紙ふぶき・レア度の立体文字は、コードで描いている（src/components/gacha3d/open-*.ts、open3d.tsx）。文字もフォントを使わず線から作った形。

## 3Dのマイホームの絵（自社制作）

| ファイル | 中身 |
|---|---|
| assets/room3d/floor-plank.jpg・floor-herringbone.jpg | 床の板と寄木（1024×1024、明るさだけ。床の色はアプリで付ける） |
| assets/room3d/wood.jpg | 棚と机の木目（512×512） |
| assets/room3d/wallpaper.jpg | 壁紙のしま・ハート・きらめき（512×512） |
| assets/room3d/rug.jpg | 丸いじゅうたん（768×768） |
| assets/room3d/view-day.jpg・view-night.jpg | 窓の外の昼と夜の景色（512×384） |

- 出所: 自社制作（2026-12-26）。外部の素材・フォント・AIは使わず、計算だけで描いた画像。作り方は scripts/gen-room3d-textures.py（numpy と Pillow で実行する）。
- 商用利用: できる（自社の著作物）。
- 部屋の形・家具・カーテン・額・ネオン・電飾・光はコードで作っている。使っている three.js 付属の部品（RoundedBoxGeometry・BufferGeometryUtils・RoomEnvironment）は three.js と同じ MIT License。

## 「画像を作る」の背景・エフェクト・テンプレートの絵（自社制作）

| ファイル | 中身 |
|---|---|
| assets/studio/bg-*.webp（6枚） | 背景（ギンガムチェック・方眼ノート・マーブル・レース・夕焼けの海・夜の街） |
| assets/studio/fx-*.webp（6枚） | エフェクト（シャボン玉・花びら・木もれ日・玉ボケ・プリズム・羽） |
| assets/studio/tx-*.webp・sc-*.webp（12枚） | テンプレートの材料（クラフト紙・紙のしわ・ちぎった紙・テープ・レコード盤・ホログラム・壁紙・金の額縁・ちり、駅の通路、窓辺の机） |
| assets/studio/font-*.webp | フォントの見本の文字（白い文字の透過画像。色はアプリで付ける） |

- 出所: 自社制作（2026-12-26）。フォントの見本のほかは、外部の素材・フォント・AIを使わず、計算だけで描いた画像。作り方は scripts/gen-studio-art.py（numpy と Pillow で実行する）。
- フォントの見本は、アプリに同梱している OFL フォントで文字を描いたもの。作り方は scripts/gen-font-samples.py。SIL Open Font License 1.1 は、フォントで作った文字の画像の利用・配布を制限していない。
- 商用利用: できる（自社の著作物）。
- テンプレートの「駅の応援広告」「推し活新聞」「バックステージパス」「レコード」などは、実在の会社・紙面・公演・商品をまねていない、架空の見た目。

## 「画像を作る」の新しいフォント10種（2026-12-26 追加）

Yomogi、Kiwi Maru、Stick、Zen Antique、Potta One、Kaisei Decol、New Tegomin、Yuji Boku、WDXL Lubrifont JP N、Hina Mincho。
どれもフォント本体は SIL Open Font License 1.1、入手元の @expo-google-fonts のパッケージは MIT。商用利用とアプリへの同梱ができる（フォント単体の販売は不可）。アプリ内の「ライセンス」にも表示している。

## 眺める機能で使う部品（2026-12-26 追加）

- expo-keep-awake（眺めている間、画面を消さない）: Expo の公式の部品、MIT License。商用利用とアプリへの同梱ができる。もともと Expo 本体が使っている物を、package.json に明記した。アプリ内の「ライセンス」では Expo の項目に含めて表示している。

## そのほか

- assets/items/（96点）: Microsoft Fluent UI Emoji、MIT License（商用可。ライセンス文は同じフォルダ）。
- assets/images/ の react-logo・expo-logo・expo-badge・tabIcons など: Expo のひな形の残り（MIT）。アプリのコードからは使っていません。

## ホームの推しの後ろのステージ10種（自社制作・2026-12-29）

- assets/stage/*.webp（メリーゴーラウンド、天使の翼、オルゴール、大時計、鳥居、本の塔、水晶の洞くつ、ネオンの夜街、クレーンゲーム、気球）。
- 出所: 自社制作。形・材質・光をすべて計算で作り、scripts/item3d/stages.py と同じ所の描く道具（kit.py・trace.c）で描いた。外部の3Dモデル・素材・フォント・AI画像生成サービスは使っていない。既存の作品・キャラクター・商品には似せていない。
- 商用利用: できる（自社の著作物）。

## ホームの5つのボタンの絵（自社制作）

| ファイル | 中身 |
|---|---|
| assets/home/window.webp・window-frame.webp | 推しの窓「白い出窓」（全部の絵と、窓枠だけの絵。壁と宝石は半透明で、アプリの中で推し色に染める） |
| assets/home/create.webp・goods.webp・live.webp・altar.webp・kisekae.webp | 5つのボタン（カメラ、紙袋、マイクと音符、祭壇、絵の具のパレット。kisekae.webp は2026-12-30に同じ道具で描いた） |
| assets/home/clock.webp・emblem.webp・corner.webp | 締切の目覚まし時計、「推し認定」の勲章、カードの角の飾り |

- 出所: 自社制作（2026-12-28）。形・材質・光をすべて計算で作り、scripts/item3d/home.py と同じ所の描く道具（kit.py・trace.c）で描いた。外部の3Dモデル・素材・フォント・AI画像生成サービスは使っていない。
- 商用利用: できる（自社の著作物）。

## ウィジェットの着せ替えの絵10種（自社制作）

assets/widget/（推しカフェのテーブル、ときめきレター、ふわふわ気球、レトロテレビのお部屋、海の底の丸窓、クレーンゲーム、雪のスノードーム、ライブの大型ビジョン、王宮の宝石箱、夢の観覧車。小と中の2枚ずつ、計20枚）

- 出所: 自社制作（2026-12-30）。形・材質・模様・光をすべて計算で作り、scripts/item3d/widgets.py と同じ所の描く道具（kit.py・trace.c）で描いた。外部の3Dモデル・写真・素材・フォント・AI画像生成サービスは使っていない。絵の中に文字は入れていない（名前と日数はアプリが重ねる）。
- 商用利用: できる（自社の著作物）。
- 実在の店・製品・作品・キャラクター・会場をまねていない。くまの景品やテレビ、ゲーム機は一般的な形。

## 案内で流す見本の曲（自社制作）

| ファイル | 中身 | 出所 | 商用利用 |
|---|---|---|---|
| assets/guide/sample-song.m4a | テーマソングの紹介で流す短い曲（17秒、くり返し） | 自社制作 | できる |

- 2027-01-01 に、メロディー・和音・音色をすべて scripts/gen-sample-song.py の計算で作りました。実在の曲・録音・音源集・AI音楽生成サービスは使っていません。

## iTunes Store の公式バッジ（Apple）

| ファイル | 中身 | 出所 | 商用利用 |
|---|---|---|---|
| assets/itunes/US_UK_iTunes_Store_Get_Badge_RGB_012618.svg | 「Get it on iTunes Store」のバッジ | Apple | できる（曲のページへのリンクにだけ） |
| assets/itunes/iTunes_Store_Small_Badge_RGB_012318.svg | 狭い所と一覧のための、小さいバッジ | Apple | 同上 |

- 2027-01-02 に、オーナーが Apple の「iTunes Store Identity Guidelines」（https://marketing.services.apple/itunes-identity-guidelines ）から取った us_uk.zip の中の絵です。1バイトも変えていません。
- 同じページに、アプリの中で使ってよいと書いてあります（"Use the iTunes Store badge in your email, digital ads, apps, websites"）。権利は Apple にあり、自社の素材ではありません。
- 決まり: 自作・翻訳・色や形の変更・かたむけ・動き・影は不可。バッジは iTunes Store の曲のページへリンクする。すき間は高さの1割以上、大きさはデジタルで高さ30以上（小さいバッジは、とても狭い所と曲の一覧だけ）。英語の絵を日本で使うことを禁じる文はなく、各国語版も配られている。
- 商標の表示は、アプリ内の「ライセンス」（src/app/about.tsx）に入れています。
