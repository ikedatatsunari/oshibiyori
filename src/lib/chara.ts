// 公式キャラクター「水ノ都 龍青」の画像とプロフィール。
// 画像を差し替えるときは assets/chara/ の同名ファイルを置き換えるだけでよい（参照はこのファイルだけ）。
export const CHARA = {
  id: 'ryusei',
  name: '水ノ都 龍青',
  shortName: '龍青',
  kana: 'みずのと りゅうせい',
  catch: '静かに燃える、蒼の光。',
  color: '#1E9BFF',
  /** 推しカラー（龍青ブルー＋夜の紺） */
  colors: ['#1E9BFF', '#10306B'],
  birthday: '07-07',
  /** 蒼夜ネオン */
  theme: { bg: ['#050913', '#0A1633', '#10306B'], glow: '#3FB4FF', text: '#BFE3FF' },
};

export const CHARA_IMAGES = {
  /** 透過の全身ちびキャラ */
  ryusei_chibi: require('../../assets/chara/ryusei_chibi.png'),
  /** 白フチの全身ちびキャラ（スタンプ用） */
  ryusei_sticker: require('../../assets/chara/ryusei_sticker.png'),
  /** 正方形アイコン（推しの写真の初期値） */
  ryusei_icon: require('../../assets/chara/ryusei_icon.jpg'),
  /** 上半身 */
  ryusei_upper: require('../../assets/chara/ryusei_upper.jpg'),
  /** スマホ壁紙 */
  ryusei_wallpaper: require('../../assets/chara/ryusei_wallpaper.jpg'),
} as const;

export type CharaImageName = keyof typeof CHARA_IMAGES;
