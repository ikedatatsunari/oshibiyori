// 3D 祭壇・痛バの文字テクスチャ（scripts/gen-gacha3d-text.py で自動生成。手で編集しない）
// フォント: Mochiy Pop One / Hachi Maru Pop / Dela Gothic One / Zen Maru Gothic / Yusei Magic（SIL OFL 1.1、商用可）
export const TEXT3D = {
  u_kocchi: { text: "こっち", aspect: 2.3805, fill: require('../../assets/gacha3d/u_kocchi_fill.png'), line: require('../../assets/gacha3d/u_kocchi_line.png') },
  u_mite: { text: "見て", aspect: 1.7093, fill: require('../../assets/gacha3d/u_mite_fill.png'), line: require('../../assets/gacha3d/u_mite_line.png') },
  u_peace: { text: "ピース", aspect: 2.3911, fill: require('../../assets/gacha3d/u_peace_fill.png'), line: require('../../assets/gacha3d/u_peace_line.png') },
  u_shite: { text: "して", aspect: 1.7557, fill: require('../../assets/gacha3d/u_shite_fill.png'), line: require('../../assets/gacha3d/u_shite_line.png') },
  u_wink: { text: "ウインク", aspect: 3.0442, fill: require('../../assets/gacha3d/u_wink_fill.png'), line: require('../../assets/gacha3d/u_wink_line.png') },
  u_dai: { text: "だい", aspect: 1.7557, fill: require('../../assets/gacha3d/u_dai_fill.png'), line: require('../../assets/gacha3d/u_dai_line.png') },
  u_suki: { text: "すき", aspect: 1.7093, fill: require('../../assets/gacha3d/u_suki_fill.png'), line: require('../../assets/gacha3d/u_suki_line.png') },
  c_toutoi: { text: "今日も推しが尊い", aspect: 6.887, fill: require('../../assets/gacha3d/c_toutoi_fill.png'), line: undefined },
  c_ouen: { text: "ずっと応援してる", aspect: 6.9474, fill: require('../../assets/gacha3d/c_ouen_fill.png'), line: undefined },
  c_deaete: { text: "出会えてよかった", aspect: 7.0714, fill: require('../../assets/gacha3d/c_deaete_fill.png'), line: undefined },
  c_arigato: { text: "いつもありがとう", aspect: 7.2661, fill: require('../../assets/gacha3d/c_arigato_fill.png'), line: undefined },
  r_R: { text: "R", aspect: 1.3444, fill: require('../../assets/gacha3d/r_R_fill.png'), line: require('../../assets/gacha3d/r_R_line.png') },
  r_SR: { text: "SR", aspect: 2.0323, fill: require('../../assets/gacha3d/r_SR_fill.png'), line: require('../../assets/gacha3d/r_SR_line.png') },
  r_SSR: { text: "SSR", aspect: 2.7419, fill: require('../../assets/gacha3d/r_SSR_fill.png'), line: require('../../assets/gacha3d/r_SSR_line.png') },
  r_UR: { text: "UR", aspect: 2.0523, fill: require('../../assets/gacha3d/r_UR_fill.png'), line: require('../../assets/gacha3d/r_UR_line.png') },
  brand: { text: "推し日和", aspect: 3.6535, fill: require('../../assets/gacha3d/brand_fill.png'), line: undefined },
  deco: { text: "OSHI DECO", aspect: 5.5111, fill: require('../../assets/gacha3d/deco_fill.png'), line: undefined },
  heart: { text: "♡", aspect: 1.0943, fill: require('../../assets/gacha3d/heart_fill.png'), line: undefined },
} as const;

export type Text3DKey = keyof typeof TEXT3D;
