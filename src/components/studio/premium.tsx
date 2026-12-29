// ガチャ「画像づくりコレクション」のテンプレート10種（2026-12-26）。
// 写真・切り抜き・写真なしのどれでも崩れないよう、写真は必ず Pic / Cutout を通して描く
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text, View } from 'react-native';

import { ItemImg, stickerImages } from '@/components/decor';
import { Glint, SoftGlow } from '@/components/gacha/card-frame';
import { lighten, readableTextColor } from '@/lib/colors';
import { yearsAt } from '@/lib/dates';
import { monthGrid, verticalChars, type TemplateKind } from '@/lib/studio';

import { textUnits } from '@/lib/gacha/text-fit';
import { TX, Tape } from './art';
import { Bars, type Layers } from './basic';
import { Cutout, darken, fill, inkOf, Pic, T, Texture, ymd, type Ctx, type G } from './parts';

const center = { alignItems: 'center', justifyContent: 'center' } as const;
const shadow = (c: Ctx, k = 1, o = 0.32) => ({ shadowColor: '#1A0E08', shadowOpacity: o, shadowRadius: c.u(9 * k), shadowOffset: { width: 0, height: c.u(5 * k) } });
/** 飾りの小さな英字（選んだフォントは使わない） */
function Tiny({ c, children, size, color, spacing = 1.2, style }: { c: Ctx; children: string; size: number; color: string; spacing?: number; style?: object }) {
  return <Text allowFontScaling={false} numberOfLines={1} style={[{ color, fontSize: c.u(size), lineHeight: c.u(size * 1.4), letterSpacing: c.u(spacing), fontWeight: '800' }, style]}>{children}</Text>;
}

/* ───────── R ───────── */

/** スクラップブック: クラフト紙にちぎった紙と写真、マスキングテープ */
const scrap: Layers = {
  base: () => <Texture src={TX.kraft} />,
  body: (c) => {
    const { u } = c;
    const a = c.colors[0];
    const st = stickerImages(c.oshi.decor);
    const deco = [st[0] ?? 'cherry_blossom', st[1] ?? 'pink_heart', st[2] ?? 'ribbon'];
    return (
      <View style={fill}>
        {/* 後ろの色紙（ドット） */}
        <View style={{ position: 'absolute', left: u(150), top: u(30), width: u(150), height: u(200), backgroundColor: lighten(a, 0.35), transform: [{ rotate: '6deg' }], overflow: 'hidden', ...shadow(c, 0.5, 0.2) }}>
          {Array.from({ length: 63 }, (_, i) => <View key={i} style={{ position: 'absolute', left: u((i % 7) * 22 + (Math.floor(i / 7) % 2 ? 11 : 0)), top: u(Math.floor(i / 7) * 22 + 6), width: u(7), height: u(7), borderRadius: u(4), backgroundColor: '#FFFFFF99' }} />)}
        </View>
        <View style={{ position: 'absolute', left: u(12), top: u(26), width: u(262), height: u(268), transform: [{ rotate: '-3deg' }], ...shadow(c) }}>
          <Image source={TX.torn} contentFit="fill" style={fill} />
          <View style={{ position: 'absolute', left: u(27), top: u(27) }}>
            <Pic ctx={c} w={u(208)} h={u(212)} />
            <View style={[fill, { borderWidth: u(1), borderColor: '#0000001A' }]} />
          </View>
        </View>
        {/* 小さなチェキ（同じ写真の寄り） */}
        <View style={{ position: 'absolute', right: u(12), top: u(206), backgroundColor: '#FFFFFF', padding: u(6), paddingBottom: u(20), transform: [{ rotate: '8deg' }], ...shadow(c) }}>
          <Pic ctx={c} w={u(90)} h={u(90)} view={{ zoom: Math.min(3, c.view.zoom * 1.7), y: Math.min(0, c.view.y - 0.25) }} />
          <View style={{ position: 'absolute', bottom: u(1), left: u(6) }}><T ctx={c} size={10} width={90} color="#6B5F78" weight="700">{ymd(c.date)}</T></View>
        </View>
        <Tape w={u(92)} color={lighten(a, 0.15)} style={{ left: u(18), top: u(22), transform: [{ rotate: '-34deg' }] }} />
        <Tape w={u(74)} color="#FFE9A3" style={{ right: u(30), top: u(192), transform: [{ rotate: '4deg' }] }} />
        {/* 名前の紙片 */}
        <View style={{ position: 'absolute', left: u(18), bottom: u(38), backgroundColor: '#FFFDF6', paddingHorizontal: u(12), paddingVertical: u(5), transform: [{ rotate: '-2deg' }], ...shadow(c, 0.6, 0.26) }}>
          <T ctx={c} size={27} width={190} color="#3B2B22" lines={2} align="left">{c.oshi.name}</T>
        </View>
        <View style={{ position: 'absolute', left: u(34), bottom: u(15), backgroundColor: a, paddingHorizontal: u(10), paddingVertical: u(2), transform: [{ rotate: '-2deg' }], ...shadow(c, 0.4, 0.2) }}>
          <T ctx={c} size={12.5} width={184} color={readableTextColor(a)} weight="800" align="left">{c.count || '今日も推しが尊い'}</T>
        </View>
        <ItemImg name={deco[0]} size={u(50)} style={{ position: 'absolute', left: u(232), top: u(14), transform: [{ rotate: '12deg' }] }} />
        <ItemImg name={deco[1]} size={u(40)} style={{ position: 'absolute', right: u(18), bottom: u(36), transform: [{ rotate: '-10deg' }] }} />
        <ItemImg name={deco[2]} size={u(38)} style={{ position: 'absolute', left: u(6), top: u(258), transform: [{ rotate: '-14deg' }] }} />
      </View>
    );
  },
};

/** 記念日カレンダー: 上が写真、下がその月のカレンダー。記念日に丸 */
const calendar: Layers = {
  body: (c) => {
    const { u, w, h } = c;
    const y = c.date.getFullYear();
    const mo = c.date.getMonth() + 1;
    const weeks = monthGrid(y, mo);
    const a = inkOf(c.colors[0]);
    const EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
    const cw = 39;
    const rh = weeks.length > 5 ? 20.5 : 24;
    return (
      <View style={[fill, { backgroundColor: '#FFFEFB' }]}>
        <Pic ctx={c} w={w} h={u(206)} />
        <LinearGradient colors={['#00000000', '#00000080']} style={{ position: 'absolute', left: 0, right: 0, top: u(120), height: u(86) }} />
        {c.fx}
        <View style={{ position: 'absolute', left: u(16), bottom: h - u(196) }}><T ctx={c} size={25} width={196} color="#FFFFFF" align="left" lines={2} style={{ textShadowColor: '#0008', textShadowRadius: u(5) }}>{c.oshi.name}</T></View>
        <View style={{ position: 'absolute', top: u(206), left: 0, right: 0, bottom: 0, overflow: 'hidden', backgroundColor: '#FFFEFB' }}>
          <Texture src={TX.paper} opacity={0.55} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: u(18), paddingTop: u(5) }}>
            <Text allowFontScaling={false} style={[{ color: a, fontSize: u(38), lineHeight: u(48), fontWeight: '900' }, c.F]}>{mo}</Text>
            <View style={{ marginLeft: u(9), flex: 1 }}>
              <Tiny c={c} size={11} color="#2B2233" spacing={2.2}>{EN[mo - 1]}</Tiny>
              <Tiny c={c} size={9} color="#A79BB0">{`${y}`}</Tiny>
            </View>
            <View style={{ alignItems: 'flex-end' }}><T ctx={c} size={12.5} width={134} color="#2B2233" weight="800" align="right">{c.count || '推しと過ごす今月'}</T></View>
          </View>
          <View style={{ marginHorizontal: u((320 - cw * 7) / 2) }}>
            <View style={{ flexDirection: 'row' }}>
              {['日', '月', '火', '水', '木', '金', '土'].map((d, i) => <Text key={d} allowFontScaling={false} style={{ width: u(cw), textAlign: 'center', fontSize: u(8.5), lineHeight: u(15), fontWeight: '800', color: i === 0 ? '#E5484D' : i === 6 ? '#2F7DD1' : '#8A7F94' }}>{d}</Text>)}
            </View>
            <View style={{ height: Math.max(1, u(0.8)), backgroundColor: lighten(a, 0.5), marginBottom: u(1) }} />
            {weeks.map((wk, r) => (
              <View key={r} style={{ flexDirection: 'row' }}>
                {wk.map((d, i) => {
                  const hit = d === c.date.getDate();
                  return (
                    <View key={i} style={{ width: u(cw), height: u(rh), ...center }}>
                      {hit ? (
                        <View style={{ position: 'absolute', width: u(34), height: u(34), ...center }}>
                          <ItemImg name="pink_heart" size={u(34)} />
                        </View>
                      ) : null}
                      <Text allowFontScaling={false} style={[{ fontSize: u(hit ? 13.5 : 13), lineHeight: u(19), fontWeight: hit ? '900' : '700', color: hit ? '#FFFFFF' : i === 0 ? '#E5484D' : i === 6 ? '#2F7DD1' : '#3B3145' }, hit ? { textShadowColor: '#A0003C', textShadowRadius: u(2) } : null]}>{d || ''}</Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
        {/* つづりのリング */}
        <View style={{ position: 'absolute', top: u(200), left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-evenly' }}>
          {Array.from({ length: 16 }, (_, i) => (
            <View key={i} style={{ width: u(5), height: u(13) }}>
              <LinearGradient colors={['#FFFFFF', '#9AA3B2', '#F4F6FA', '#707A8C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1, borderRadius: u(3) }} />
            </View>
          ))}
        </View>
      </View>
    );
  },
};

/** 号外しんぶん: 白抜きのたて見出し、写真、段組みの記事 */
const news: Layers = {
  body: (c) => {
    const { u } = c;
    const ink = '#231E1A';
    const title = c.anniversary ? c.anniversary.title : '尊すぎる';
    // 名前が長いと見出しが2行になるので、そのぶん写真を低くする
    const long = textUnits(c.oshi.name) > 13;
    const ph = long ? 192 : 214;
    const big = verticalChars(title, 8);
    const vs = Math.min(38, (ph - 10) / big.length);
    const lead = c.days === 0 ? '本日ついに当日！' : c.days === null ? '本日も絶好調' : `あと${c.days}日に迫る`;
    const body = `【推し活部】${c.oshi.name}の${c.anniversary?.title ?? '魅力'}をめぐり、全国のファンから喜びの声が相次いでいる。取材に応じたファンは「毎日が幸せ。出会えたことに感謝しかない」と涙ながらに語った。専門家は「この尊さは観測史上最大」と分析。部屋に祭壇を設ける動きも広がっており、関係者は「ペンライトの準備を」と呼びかけている。`;
    const col = (t: string, wd: number) => <Text allowFontScaling={false} style={{ width: u(wd), color: ink, fontSize: u(6.6), lineHeight: u(10.2), fontWeight: '500', textAlign: 'justify' }}>{t}</Text>;
    return (
      <View style={[fill, { backgroundColor: '#EDE6D6' }]}>
        <Texture src={TX.paper} opacity={0.95} />
        <View style={{ position: 'absolute', left: u(14), right: u(14), top: u(12), bottom: u(12) }}>
          {/* 題字 */}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ backgroundColor: '#C62828', paddingHorizontal: u(9), paddingVertical: u(1) }}><Text allowFontScaling={false} style={[{ color: '#FFFFFF', fontSize: u(23), lineHeight: u(33), fontWeight: '900', letterSpacing: u(3) }, c.F]}>号外</Text></View>
            <Text allowFontScaling={false} style={[{ color: ink, fontSize: u(29), lineHeight: u(40), fontWeight: '900', letterSpacing: u(4) }, c.F]}>推し活新聞</Text>
            <View style={{ alignItems: 'flex-end' }}>
              <Tiny c={c} size={7} color={ink} spacing={0.4}>{ymd(c.date)}</Tiny>
              <Tiny c={c} size={6.4} color={ink} spacing={0.2}>発行：推し活部</Tiny>
            </View>
          </View>
          <View style={{ height: u(2), backgroundColor: ink, marginTop: u(3) }} />
          <View style={{ height: Math.max(1, u(0.7)), backgroundColor: ink, marginTop: u(1.5) }} />
          <View style={{ marginTop: u(4) }}><T ctx={c} size={long ? 33 : 30} width={292} color={ink} lines={2}>{`${c.oshi.name}、${lead}`}</T></View>
          <View style={{ flexDirection: 'row', gap: u(8), marginTop: u(5) }}>
            <View style={{ width: u(236) }}>
              <View>
                <Pic ctx={c} w={u(236)} h={u(ph)} />
                <LinearGradient colors={['#6B4A2A2E', '#2A1A0A38']} style={fill} />
                {c.fx}
                <View style={[fill, { borderWidth: u(1.2), borderColor: ink }]} />
              </View>
              <Text allowFontScaling={false} numberOfLines={1} style={{ color: ink, fontSize: u(6.8), lineHeight: u(12), fontWeight: '600' }}>▲ファンに笑顔で応える{c.oshi.name}（{c.date.getMonth() + 1}月、推し活部撮影）</Text>
            </View>
            {/* 白抜きのたて見出し */}
            <View style={{ width: u(48), height: u(ph + 12), backgroundColor: ink, alignItems: 'center', justifyContent: 'center' }}>
              {big.map((ch, i) => <Text key={i} allowFontScaling={false} style={[{ color: '#FFFFFF', fontSize: u(vs * 0.86), lineHeight: u(vs), fontWeight: '900', textAlign: 'center' }, c.F, ch === 'ー' || ch === '〜' ? { transform: [{ rotate: '90deg' }] } : null]}>{ch}</Text>)}
            </View>
          </View>
          <View style={{ height: Math.max(1, u(0.8)), backgroundColor: ink, marginVertical: u(5) }} />
          <View style={{ flexDirection: 'row', gap: u(8) }}>
            {col(body, 142)}
            <View style={{ width: Math.max(1, u(0.6)), backgroundColor: '#231E1A88' }} />
            <View style={{ width: u(140), gap: u(4) }}>
              <View style={{ borderWidth: u(1.2), borderColor: ink, padding: u(5) }}>
                <T ctx={c} size={13} width={126} color="#C62828">{c.sub || '推しは人生'}</T>
                <Text allowFontScaling={false} style={{ color: ink, fontSize: u(6.4), lineHeight: u(9.6), fontWeight: '600', textAlign: 'center' }}>街の声「尊い」98％（推し活部調べ）</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(6) }}>
                <View style={{ flex: 1, backgroundColor: ink, paddingVertical: u(3) }}><Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: u(7.4), lineHeight: u(11), fontWeight: '800', textAlign: 'center' }}>今日の運勢：推し活 大吉</Text></View>
                <Bars u={u} w={34} h={15} color={ink} />
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  },
};

/* ───────── SR ───────── */

/** 4コマフォト: 写真機のたて長シール。1枚ずつ寄りと色を変える */
const fourcut: Layers = {
  base: (c) => <LinearGradient colors={[lighten(c.colors[0], 0.62), lighten(c.colors[c.colors.length - 1], 0.45)]} style={fill} />,
  body: (c) => {
    const { u } = c;
    const a = c.colors[0];
    const footInk = readableTextColor(c.colors[c.colors.length - 1]);
    const z = (k: number) => Math.min(3, c.view.zoom * k);
    const shots: { v: { zoom?: number; x?: number; y?: number }; tone: G }[] = [
      { v: {}, tone: ['#FFFFFF1F', '#FFFFFF00'] },
      { v: { zoom: z(1.75), y: Math.min(0, c.view.y - 0.2) }, tone: [`${lighten(a, 0.3)}40`, `${a}26`] },
      { v: { zoom: z(1.35), x: 0.5 }, tone: ['#FFD9A033', '#FF9A6B26'] },
      { v: { zoom: z(1.2), x: -0.4 }, tone: ['#BFE3FF40', '#7FA8FF26'] },
    ];
    const cap = ['♡', 'ＺＯＯＭ！', 'だいすき', 'またね'];
    return (
      <View style={[fill, center]}>
        <View style={{ width: u(220), height: u(612), backgroundColor: '#FFFFFF', borderRadius: u(5), alignItems: 'center', paddingTop: u(12), gap: u(7), ...shadow(c, 1.3) }}>
          <LinearGradient colors={[a, c.colors[c.colors.length - 1]]} style={[fill, { borderRadius: u(5) }]} />
          <View style={[fill, { borderRadius: u(5), overflow: 'hidden' }]}><Texture src={TX.paper} opacity={0.4} /></View>
          {shots.map((s, i) => (
            <View key={i} style={{ borderRadius: u(3), overflow: 'hidden', borderWidth: u(2), borderColor: '#FFFFFF' }}>
              <Pic ctx={c} w={u(194)} h={u(121)} view={s.v} />
              <LinearGradient colors={s.tone} style={fill} />
              <View style={{ position: 'absolute', [i % 2 ? 'left' : 'right']: u(7), bottom: u(3), transform: [{ rotate: i % 2 ? '-6deg' : '6deg' }] }}>
                <Text allowFontScaling={false} style={[{ color: '#FFFFFF', fontSize: u(i === 0 ? 26 : 16), lineHeight: u(i === 0 ? 34 : 24), fontWeight: '900', textShadowColor: darken(a, 0.45), textShadowRadius: u(4), textShadowOffset: { width: 0, height: 0 } }, c.F]}>{cap[i]}</Text>
              </View>
            </View>
          ))}
          <View style={{ alignItems: 'center', marginTop: -u(1) }}>
            <T ctx={c} size={23} width={196} color={footInk} lines={2}>{c.oshi.name}</T>
            <T ctx={c} size={10.5} width={196} color={footInk} weight="700" spacing={0.6}>{`${ymd(c.date)}${c.anniversary ? `  ${c.anniversary.title}` : ''}`}</T>
          </View>
        </View>
        <ItemImg name="sparkles" size={u(40)} style={{ position: 'absolute', right: u(4), top: u(6) }} />
        <ItemImg name="two_hearts" size={u(36)} style={{ position: 'absolute', left: u(4), bottom: u(14) }} />
      </View>
    );
  },
};

/** レコードジャケット: 盤が半分のぞくLPと、再生のバー */
const record: Layers = {
  base: (c) => (
    <>
      <LinearGradient colors={[darken(c.colors[0], 0.35), darken(c.colors[c.colors.length - 1], 0.6), '#120E1C']} start={{ x: 0, y: 0 }} end={{ x: 0.8, y: 1 }} style={fill} />
      <SoftGlow color={lighten(c.colors[0], 0.3)} style={{ left: -c.w * 0.2, top: -c.h * 0.1, width: c.w * 1.4, height: c.h * 0.95, opacity: 0.55 }} />
    </>
  ),
  veil: () => <LinearGradient colors={['#00000033', '#000000A8']} style={fill} />,
  body: (c) => {
    const { u } = c;
    const song = c.oshi.song;
    const title = song?.title || c.anniversary?.title || '推しのうた';
    const p = c.days === null ? 0.62 : Math.max(0.04, Math.min(1, 1 - c.days / 365));
    const V = 206;
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <View style={{ marginTop: u(32), width: u(288), height: u(218) }}>
          <View style={{ position: 'absolute', left: u(82), top: u(6), width: u(V), height: u(V), borderRadius: u(V), ...shadow(c, 1.2, 0.5), backgroundColor: '#0A0A0C' }}>
            <Image source={TX.vinyl} contentFit="fill" style={fill} />
            <View style={{ position: 'absolute', left: u(V * 0.33), top: u(V * 0.33), width: u(V * 0.34), height: u(V * 0.34), borderRadius: u(V), overflow: 'hidden', backgroundColor: c.colors[0], ...center }}>
              <LinearGradient colors={[lighten(c.colors[0], 0.25), c.colors[c.colors.length - 1]]} style={fill} />
              <View style={{ width: u(8), height: u(8), borderRadius: u(4), backgroundColor: '#120E1C' }} />
            </View>
          </View>
          <View style={{ position: 'absolute', left: 0, top: 0, ...shadow(c, 1.4, 0.5), backgroundColor: '#FFFFFF' }}>
            <Pic ctx={c} w={u(218)} h={u(218)} />
            <LinearGradient colors={['#FFFFFF2E', '#FFFFFF00', '#00000026']} locations={[0, 0.4, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
            {/* 背の折り目と、紙のすれ */}
            <LinearGradient colors={['#00000040', '#FFFFFF33', '#00000000']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: u(7) }} />
            <View style={{ position: 'absolute', left: u(12), top: u(10), backgroundColor: '#FFFFFFE8', paddingHorizontal: u(6), paddingVertical: u(1) }}><Tiny c={c} size={7} color="#2B2233">STEREO  33⅓ RPM</Tiny></View>
          </View>
        </View>
        <View style={{ marginTop: u(16) }}><T ctx={c} size={23} width={280} color="#FFFFFF" align="left">{title}</T></View>
        <T ctx={c} size={14} width={280} color="#FFFFFFC8" weight="700" align="left">{song?.artist && song.title ? `${c.oshi.name} / ${song.artist}` : c.oshi.name}</T>
        <View style={{ width: u(280), marginTop: u(9) }}>
          <View style={{ height: u(3.6), borderRadius: u(2), backgroundColor: '#FFFFFF40' }}>
            <View style={{ width: `${p * 100}%`, height: '100%', borderRadius: u(2), backgroundColor: '#FFFFFF' }} />
            <View style={{ position: 'absolute', left: u(280 * p - 5), top: -u(3.2), width: u(10), height: u(10), borderRadius: u(5), backgroundColor: '#FFFFFF' }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: u(4) }}>
            <Tiny c={c} size={8.5} color="#FFFFFFB0" spacing={0.4}>{c.count || '今日も推し活中'}</Tiny>
            <Tiny c={c} size={8.5} color="#FFFFFFB0" spacing={0.4}>{ymd(c.date)}</Tiny>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: u(30), marginTop: u(2) }}>
          <Skip c={c} back />
          <View style={{ width: u(44), height: u(44), borderRadius: u(22), backgroundColor: '#FFFFFF', flexDirection: 'row', gap: u(5), ...center }}>
            {[0, 1].map((i) => <View key={i} style={{ width: u(5), height: u(17), borderRadius: u(1.5), backgroundColor: darken(c.colors[0], 0.45) }} />)}
          </View>
          <Skip c={c} />
        </View>
      </View>
    );
  },
};

function Skip({ c, back }: { c: Ctx; back?: boolean }) {
  const { u } = c;
  const tri = <View style={{ width: 0, height: 0, borderTopWidth: u(8), borderBottomWidth: u(8), borderLeftWidth: u(12), borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#FFFFFF' }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', transform: [{ scaleX: back ? -1 : 1 }] }}>
      {tri}
      <View style={{ width: u(3), height: u(16), borderRadius: u(1), backgroundColor: '#FFFFFF' }} />
    </View>
  );
}

/** バックステージパス: ストラップで下がるラミネートの関係者証 */
const pass: Layers = {
  base: (c) => (
    <>
      <LinearGradient colors={['#17122B', darken(c.colors[0], 0.6), '#0C0A18']} style={fill} />
      {([[0.1, 0.2, 0.7], [0.75, 0.1, 0.6], [0.85, 0.6, 0.8], [0.02, 0.75, 0.7]] as const).map(([x, y, s], i) => <SoftGlow key={i} color={i % 2 ? '#FFFFFF' : lighten(c.colors[0], 0.2)} style={{ left: (x - s / 2) * c.w, top: y * c.h - (s / 2) * c.w, width: s * c.w, height: s * c.w, opacity: 0.4 }} />)}
    </>
  ),
  body: (c) => {
    const { u } = c;
    const a = c.colors[0];
    const no = `No.${String(Math.abs(c.date.getTime() / 864e5) | 0).slice(-6)}`;
    const strap = (l: number, r: number) => (
      <LinearGradient colors={[darken(a, 0.35), a, lighten(a, 0.2), a, darken(a, 0.35)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: u(l), top: -u(40), width: u(20), height: u(118), transform: [{ rotate: `${r}deg` }] }} />
    );
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        {strap(112, -15)}
        {strap(168, 15)}
        {/* 金具 */}
        <LinearGradient colors={['#FFFFFF', '#9AA3B2', '#E8ECF2', '#6E7A92']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: u(52), width: u(26), height: u(17), borderRadius: u(4) }} />
        <View style={{ position: 'absolute', top: u(64), width: u(14), height: u(20), borderRadius: u(7), borderWidth: u(3), borderColor: '#C9D2E0' }} />
        <View style={{ marginTop: u(74), width: u(232), height: u(346), borderRadius: u(14), backgroundColor: '#FFFFFF', transform: [{ rotate: '-1.5deg' }], ...shadow(c, 1.6, 0.55) }}>
          <View style={[fill, { borderRadius: u(14), overflow: 'hidden' }]}>
            <LinearGradient colors={[a, c.colors[c.colors.length - 1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: u(62), paddingTop: u(20), alignItems: 'center' }}>
              <Tiny c={c} size={19} color={readableTextColor(a)} spacing={3.4}>ALL ACCESS</Tiny>
            </LinearGradient>
            {/* ホログラムの帯 */}
            <View style={{ height: u(13), overflow: 'hidden' }}><Image source={TX.holo} contentFit="cover" style={fill} /></View>
            <View style={{ alignItems: 'center', paddingTop: u(11) }}>
              <View>
                <Pic ctx={c} w={u(158)} h={u(150)} style={{ borderRadius: u(6) }} />
                <View style={[fill, { borderRadius: u(6), borderWidth: u(2), borderColor: a }]} />
              </View>
              <View style={{ marginTop: u(5) }}><T ctx={c} size={25} width={208} color="#2B2233" lines={2}>{c.oshi.name}</T></View>
              <T ctx={c} size={11} width={208} color="#7A6E85" weight="700">{c.count || '推し活スタッフ証'}</T>
            </View>
            <View style={{ position: 'absolute', left: u(13), right: u(13), bottom: u(9), flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View><Tiny c={c} size={6.6} color="#A79BB0">DATE</Tiny><Tiny c={c} size={9} color="#2B2233" spacing={0.4}>{ymd(c.date)}</Tiny></View>
              <Bars u={u} w={78} h={17} />
              <View style={{ alignItems: 'flex-end' }}><Tiny c={c} size={6.6} color="#A79BB0">STAFF</Tiny><Tiny c={c} size={9} color="#2B2233" spacing={0.2}>{no}</Tiny></View>
            </View>
            {/* ラミネートのつや */}
            <LinearGradient colors={['#FFFFFF00', '#FFFFFF59', '#FFFFFF00', '#FFFFFF2E', '#FFFFFF00']} locations={[0.18, 0.3, 0.42, 0.5, 0.56]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
          </View>
          <View style={[fill, { borderRadius: u(14), borderWidth: u(1.4), borderColor: '#FFFFFFD8' }]} />
          <View style={{ position: 'absolute', alignSelf: 'center', top: u(6), width: u(40), height: u(8), borderRadius: u(4), backgroundColor: '#1A1430' }} />
        </View>
      </View>
    );
  },
};

/* ───────── SSR ───────── */

/** アクリルスタンド: 窓辺の机に立つ。切り抜きがあれば形どおり、なければ角丸の板 */
const acsta: Layers = {
  base: () => <Texture src={TX.desk} />,
  body: (c) => {
    const { u } = c;
    const a = c.colors[0];
    const cut = !!c.oshi.cutoutUri;
    const S = 238;
    const by = 312; // 台座の上の面の高さ
    return (
      <View style={fill}>
        {/* 机に落ちる影（光は左上から） */}
        <SoftGlow color="#2A1408" style={{ left: u(62), top: u(by - 12), width: u(256), height: u(58), opacity: 0.6 }} />
        <SoftGlow color={lighten(a, 0.4)} style={{ left: u(70), top: u(by + 4), width: u(180), height: u(40), opacity: 0.5 }} />
        {/* 台座（透明な楕円の板） */}
        <View style={{ position: 'absolute', left: u(76), top: u(by - 73), width: u(168), height: u(168), borderRadius: u(84), backgroundColor: '#C9DCE8', opacity: 0.85, transform: [{ scaleY: 0.25 }, { translateY: u(24) }] }} />
        <View style={{ position: 'absolute', left: u(76), top: u(by - 73), width: u(168), height: u(168), borderRadius: u(84), transform: [{ scaleY: 0.25 }] }}>
          <LinearGradient colors={['#FFFFFFF5', lighten(a, 0.72), '#FFFFFFE8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: u(84), borderWidth: u(2), borderColor: '#FFFFFF' }} />
        </View>
        {cut ? (
          <View style={{ position: 'absolute', left: u(160 - S / 2), top: u(by - S + 5) }}>
            {/* アクリルの厚み（右下に青みの板） → 白いふち → 絵 */}
            <View style={{ position: 'absolute', left: u(3.4), top: u(2.4), opacity: 0.55 }}><Image source={{ uri: c.oshi.cutoutUri }} contentFit="contain" tintColor="#8FB4CC" style={{ width: u(S), height: u(S) }} /></View>
            <Cutout ctx={c} size={u(S)} outline={u(5)} />
          </View>
        ) : (
          <View style={{ position: 'absolute', left: u(160 - 88), top: u(by - 236), width: u(176), height: u(236) }}>
            <View style={{ position: 'absolute', left: u(5), top: u(3), right: -u(5), bottom: -u(3), borderRadius: u(26), backgroundColor: '#9FC0D4', opacity: 0.8 }} />
            <View style={{ flex: 1, borderRadius: u(26), backgroundColor: '#FFFFFFF0', padding: u(7), borderWidth: u(1.2), borderColor: '#FFFFFF' }}>
              <Pic ctx={c} w={u(159.6)} h={u(219.6)} style={{ borderRadius: u(19) }} />
            </View>
            <LinearGradient colors={['#FFFFFF00', '#FFFFFF80', '#FFFFFF00', '#FFFFFF40', '#FFFFFF00']} locations={[0.14, 0.24, 0.36, 0.43, 0.48]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: u(26) }]} />
          </View>
        )}
        {/* 差しこみの金具のかわりの、手前の名札 */}
        <View style={{ position: 'absolute', left: u(50), top: u(by + 27), width: u(220), alignItems: 'center' }}>
          <LinearGradient colors={['#FFFFFFFA', lighten(a, 0.84)]} style={{ borderRadius: u(9), paddingHorizontal: u(14), paddingVertical: u(4), borderWidth: u(1.2), borderColor: '#FFFFFF', ...shadow(c, 0.8, 0.3) }}>
            <T ctx={c} size={22} width={186} color={inkOf(a)} lines={2}>{c.oshi.name}</T>
            <T ctx={c} size={10.5} width={186} color="#6B5F78" weight="700">{c.count || '今日もここにいてくれる'}</T>
          </LinearGradient>
        </View>
        <Glint s={u(46)} style={{ left: u(cut ? 214 : 226), top: u(62) }} />
        <Glint s={u(26)} style={{ left: u(62), top: u(250) }} />
      </View>
    );
  },
};

/** 映画ポスター: 全面の写真に色をのせ、大きな題字とスタッフの名前 */
const poster: Layers = {
  body: (c) => {
    const { u, w, h } = c;
    const a = c.colors[0];
    const line = c.anniversary ? (c.days === 0 ? '本日、公開。' : `${c.date.getMonth() + 1}月${c.date.getDate()}日、運命の公開。`) : '好評上映中。';
    return (
      <View style={fill}>
        <Pic ctx={c} w={w} h={h * 0.86} />
        {/* 色の統一: 上は推し色、下は黒へ */}
        <LinearGradient colors={[`${darken(a, 0.5)}B0`, `${darken(a, 0.3)}2E`, '#07050C00']} locations={[0, 0.3, 0.5]} style={fill} />
        <LinearGradient colors={['#07050C00', '#07050CB0', '#07050C', '#07050C']} locations={[0.42, 0.66, 0.84, 1]} style={fill} />
        <SoftGlow color={lighten(a, 0.2)} style={{ left: -w * 0.3, top: h * 0.42, width: w * 1.6, height: h * 0.4, opacity: 0.42 }} />
        <Texture src={TX.poster} />
        {c.fx}
        <View style={{ position: 'absolute', top: u(16), left: 0, right: 0, alignItems: 'center' }}>
          <T ctx={c} size={13} width={260} color="#FFFFFF" weight="700" spacing={2.4} style={{ textShadowColor: '#000A', textShadowRadius: u(5) }}>出会ってしまった、光。</T>
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: u(20), alignItems: 'center' }}>
          <Tiny c={c} size={8.5} color={lighten(a, 0.55)} spacing={4}>{c.head}</Tiny>
          <T ctx={c} size={56} width={272} color="#FFFFFF" lines={2} spacing={1} style={{ textShadowColor: lighten(a, 0.1), textShadowRadius: u(16) }}>{c.oshi.name}</T>
          <LinearGradient colors={['#FFFFFF00', '#FFFFFF', '#FFFFFF00']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: u(220), height: Math.max(1, u(0.8)), marginVertical: u(4) }} />
          <T ctx={c} size={15} width={260} color="#FFE9A3" weight="800" spacing={1}>{line}</T>
          <Text allowFontScaling={false} style={{ marginTop: u(4), width: u(262), color: '#FFFFFF99', fontSize: u(6.4), lineHeight: u(9.6), fontWeight: '600', textAlign: 'center', letterSpacing: u(0.5) }}>{`主演 ${c.oshi.name}　共演 すべてのファン　音楽 鳴りやまない鼓動\n照明 ペンライト　美術 祭壇　製作 推し活委員会`}</Text>
        </View>
      </View>
    );
  },
};

/** 駅の応援広告: 通路の壁に光る大きな看板 */
const billboard: Layers = {
  body: (c) => {
    const { u } = c;
    const a = c.colors[0];
    const bday = c.anniversary?.kind === 'birthday';
    const W = 216;
    const H = 240;
    return (
      <View style={fill}>
        <Texture src={TX.station} />
        <SoftGlow color="#FFFFFF" style={{ left: u(-10), top: u(-6), width: u(340), height: u(370), opacity: 0.55 }} />
        <View style={{ position: 'absolute', left: u(160 - W / 2 - 6), top: u(48), width: u(W + 12), height: u(H + 12), backgroundColor: '#23272E', borderRadius: u(3), ...shadow(c, 1.2, 0.5) }}>
          <LinearGradient colors={['#6A727E', '#2A2F37', '#14171C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[fill, { borderRadius: u(3) }]} />
          <View style={{ position: 'absolute', left: u(6), top: u(6), width: u(W), height: u(H), overflow: 'hidden', backgroundColor: a }}>
            <LinearGradient colors={[lighten(a, 0.55), a, c.colors[c.colors.length - 1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
            <View style={{ position: 'absolute', right: 0, top: 0 }}>
              <Pic ctx={c} w={u(W)} h={u(H * 0.74)} />
              <LinearGradient colors={[`${a}00`, a]} locations={[0.68, 1]} style={fill} />
            </View>
            {c.fx}
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: u(8), alignItems: 'center' }}>
              <Tiny c={c} size={bday ? 15 : 12.5} color={readableTextColor(a)} spacing={1.8} style={{ fontStyle: 'italic' }}>{bday ? 'Happy Birthday' : c.head}</Tiny>
              <T ctx={c} size={33} width={200} color={readableTextColor(a)} lines={2}>{c.oshi.name}</T>
              <T ctx={c} size={10} width={200} color={readableTextColor(a)} weight="700">{c.dateText ? `${c.dateText}　生まれてきてくれてありがとう`.replace('生まれてきてくれて', bday ? '生まれてきてくれて' : '出会ってくれて') : 'これからもずっと応援しています'}</T>
            </View>
            {/* 看板のガラスと、中の明かり */}
            <LinearGradient colors={['#FFFFFF40', '#FFFFFF0A', '#FFFFFF00', '#FFFFFF1F']} locations={[0, 0.25, 0.7, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
          </View>
        </View>
        {/* 広告主の小さな札 */}
        <View style={{ position: 'absolute', left: u(160 - 54), top: u(304), width: u(108), backgroundColor: '#F4F6F8', borderRadius: u(1.5), alignItems: 'center', paddingVertical: u(1) }}>
          <Tiny c={c} size={6.4} color="#4A5260" spacing={0.4}>広告主：ファン一同</Tiny>
        </View>
        {/* 床の映り込み */}
        <SoftGlow color={lighten(a, 0.45)} style={{ left: u(52), top: u(336), width: u(216), height: u(66), opacity: 0.55 }} />
      </View>
    );
  },
};

/* ───────── UR ───────── */

/** 美術館の名画: 金の額縁、ダマスク柄の壁、上からの照明、真ちゅうの銘板 */
const museum: Layers = {
  body: (c) => {
    const { u, w, h } = c;
    const a = c.colors[0];
    // 壁の色は推し色を深くしたもの（白・黒の推し色でも壁に見えるように下限を置く）
    const wall = darken(a, readableTextColor(a) === '#FFFFFF' ? 0.48 : 0.66);
    const FW = 228;
    const FH = 285;
    const B = (132 / 960) * FW;
    const fx = (320 - FW) / 2;
    const fy = 42;
    const years = c.anniversary && c.anniversary.repeatYearly && !c.anniversary.noYear ? yearsAt(c.anniversary.date, c.date) : 0;
    return (
      <View style={fill}>
        <LinearGradient colors={[lighten(wall, 0.12), wall, darken(wall, 0.45)]} style={fill} />
        <Texture src={TX.damask} />
        {/* 腰壁 */}
        <LinearGradient colors={[darken(wall, 0.25), darken(wall, 0.62)]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: u(34) }} />
        <LinearGradient colors={['#FFF1B8', '#C9973A', '#6A4412']} style={{ position: 'absolute', left: 0, right: 0, bottom: u(33), height: u(4) }} />
        {/* 照明の光のたまり */}
        <SoftGlow color="#FFF0CC" style={{ left: -w * 0.16, top: -h * 0.16, width: w * 1.32, height: h * 0.98, opacity: 0.62 }} />
        <SoftGlow color="#FFFFFF" style={{ left: w * 0.12, top: -h * 0.12, width: w * 0.76, height: h * 0.5, opacity: 0.5 }} />
        <LinearGradient colors={['#00000066', '#00000000', '#00000000', '#00000066']} locations={[0, 0.24, 0.76, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={fill} />
        {/* 額の影 */}
        <SoftGlow color="#000000" style={{ left: u(fx - 16), top: u(fy + 6), width: u(FW + 44), height: u(FH + 44), opacity: 0.85 }} />
        <View style={{ position: 'absolute', left: u(fx), top: u(fy), width: u(FW), height: u(FH) }}>
          <View style={{ position: 'absolute', left: u(B - 1), top: u(B - 1) }}>
            <Pic ctx={c} w={u(FW - B * 2 + 2)} h={u(FH - B * 2 + 2)} />
            {/* 油絵のつや: うすい黄みと、布の目 */}
            <LinearGradient colors={['#FFE9B030', '#8A5A2018', '#2A140638']} style={fill} />
            <Texture src={TX.paper} opacity={0.5} />
            {c.fx}
          </View>
          <Image source={TX.frame} contentFit="fill" style={fill} />
        </View>
        {/* 絵画用の照明 */}
        <LinearGradient colors={['#6A4412', '#FFF1B8', '#C9973A', '#6A4412']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: u(112), top: u(22), width: u(96), height: u(9), borderRadius: u(4.5) }} />
        <LinearGradient colors={['#C9973A', '#6A4412']} style={{ position: 'absolute', left: u(157), top: u(28), width: u(6), height: u(16) }} />
        <SoftGlow color="#FFFBE6" style={{ left: u(100), top: u(18), width: u(120), height: u(34), opacity: 0.9 }} />
        {/* 真ちゅうの銘板 */}
        <View style={{ position: 'absolute', left: u(70), top: u(fy + FH + 5), width: u(180), alignItems: 'center' }}>
          <LinearGradient colors={['#FFF3C4', '#D9A94A', '#F7DC8A', '#B8842A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: u(3), paddingHorizontal: u(12), paddingVertical: u(2), borderWidth: u(0.8), borderColor: '#FFF6D0', ...shadow(c, 0.6, 0.5) }}>
            <T ctx={c} size={17} width={150} color="#3A2404" lines={2} style={{ textShadowColor: '#FFF6D0', textShadowRadius: 0.1, textShadowOffset: { width: 0, height: u(0.7) } }}>{c.oshi.name}</T>
            <T ctx={c} size={8.6} width={150} color="#4A300A" weight="700">{`《${c.anniversary?.title ?? '最愛'}》 ${c.date.getFullYear()}年${years > 0 ? `　${years}${c.anniversary?.kind === 'birthday' ? '歳' : '周年'}` : ''}`}</T>
          </LinearGradient>
        </View>
        <Glint s={u(40)} style={{ left: u(fx + FW - 32), top: u(fy - 6) }} color="#FFF6D0" />
        <Glint s={u(24)} style={{ left: u(fx - 2), top: u(fy + FH - 34) }} color="#FFF6D0" />
      </View>
    );
  },
};

export const PREMIUM: Partial<Record<TemplateKind, Layers>> = { scrap, calendar, news, fourcut, record, pass, acsta, poster, billboard, museum };
