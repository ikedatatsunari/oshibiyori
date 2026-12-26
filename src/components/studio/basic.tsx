// はじめから使えるテンプレート18種。配置は前の版のまま、質感・影・文字組みを作り直した（2026-12-26）
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Text, View, type ViewStyle } from 'react-native';

import { ItemImg, stickerImages } from '@/components/decor';
import { Glint, SoftGlow, SoftRays } from '@/components/gacha/card-frame';
import { CHARA, CHARA_IMAGES } from '@/lib/chara';
import { lighten, readableTextColor } from '@/lib/colors';
import type { TemplateKind } from '@/lib/studio';

import { TX, Tape } from './art';
import { darken, fill, inkOf, Photo, Pic, RuleText, T, Texture, ymd, type Ctx, type G } from './parts';

export type Layers = {
  /** テンプレートだけの地（背景アイテムを選んでいないとき） */
  base?: (c: Ctx) => ReactNode;
  /** 背景アイテムを選んでも、文字が読めるように敷く膜 */
  veil?: (c: Ctx) => ReactNode;
  body: (c: Ctx) => ReactNode;
};

const center = { alignItems: 'center', justifyContent: 'center' } as const;
/** 背景の絵の上でも読めるように、文字のまわりに薄い影をつける */
const lift = (c: Ctx) => (c.hasBg && c.fg === '#FFFFFF' ? { textShadowColor: `${darken(c.colors[0], 0.62)}E6`, textShadowRadius: c.u(4.5), textShadowOffset: { width: 0, height: c.u(0.6) } } : c.fg === '#FFFFFF' ? { textShadowColor: '#00000066', textShadowRadius: c.u(5), textShadowOffset: { width: 0, height: c.u(1) } } : { textShadowColor: '#FFFFFFAA', textShadowRadius: c.u(5), textShadowOffset: { width: 0, height: 0 } });
const night: Layers['base'] = () => <LinearGradient colors={['#1B1430', '#0B0B14', '#120E22']} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={fill} />;
const dim = (o: string) => function Dim() {
  return <View style={[fill, { backgroundColor: `#07060F${o}` }]} />;
};
const countOr = (c: Ctx, alt: string) => c.count || alt;

/** 名前の帯（金の細いふちの札） */
function Ribbon({ c, children, w, size, bg, ink }: { c: Ctx; children: string; w: number; size: number; bg: G; ink: string }) {
  return (
    <LinearGradient colors={bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: c.u(99), paddingHorizontal: c.u(16), paddingVertical: c.u(4), borderWidth: c.u(1.2), borderColor: '#FFFFFFD0', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: c.u(7), shadowOffset: { width: 0, height: c.u(3) } }}>
      <T ctx={c} size={size} width={w} color={ink} lines={2}>{children}</T>
    </LinearGradient>
  );
}

const celebrate: Layers = {
  body: (c) => {
    const { u } = c;
    return (
      <View style={[fill, center, { gap: u(7) }]}>
        <T ctx={c} size={21} width={292} color={c.fg} spacing={2.4} style={lift(c)}>{c.head}</T>
        <Photo ctx={c} size={u(146)} radius={u(73)} />
        <View style={{ marginTop: -u(16) }}>
          <Ribbon c={c} w={210} size={21} bg={[lighten(c.colors[0], 0.12), c.colors[0]]} ink={readableTextColor(c.colors[0])}>{c.oshi.name}</Ribbon>
        </View>
        {c.sub ? <T ctx={c} size={14.5} width={280} color={c.fg} weight="800" style={lift(c)}>{c.sub}</T> : null}
        {c.dateText ? <RuleText ctx={c} size={12} color={c.fg} style={lift(c)}>{c.dateText}</RuleText> : null}
      </View>
    );
  },
};

const countdown: Layers = {
  body: (c) => {
    const { u } = c;
    const today = c.days === 0;
    return (
      <View style={[fill, center, { gap: u(3) }]}>
        <Photo ctx={c} size={u(128)} radius={u(30)} />
        <View style={{ height: u(8) }} />
        <T ctx={c} size={16} width={286} color={c.fg} weight="800" lines={2} style={lift(c)}>{c.anniversary ? `${c.oshi.name}の${c.anniversary.title}まで` : `${c.oshi.name}に会えてよかった`}</T>
        <T ctx={c} size={today ? 62 : 84} width={280} color={c.fg} style={[lift(c), { lineHeight: u(today ? 78 : 98) }]}>{c.days === null ? '♡' : today ? 'TODAY' : `${c.days}`}</T>
        {c.days === null ? null : <RuleText ctx={c} size={14} color={c.fg} spacing={3} style={lift(c)}>{today ? 'おめでとう！' : 'DAYS TO GO'}</RuleText>}
        {c.dateText ? <T ctx={c} size={12.5} width={260} color={c.fg} weight="700" spacing={1} style={lift(c)}>{c.dateText}</T> : null}
      </View>
    );
  },
};

const wallpaper: Layers = {
  // ロック画面の時計とウィジェットの場所（上の4割）を空けておく
  body: (c) => {
    const { u } = c;
    return (
      <View style={[fill, { alignItems: 'center', paddingTop: u(292), gap: u(10) }]}>
        <Photo ctx={c} size={u(192)} radius={u(96)} />
        <View style={{ height: u(2) }} />
        <T ctx={c} size={25} width={268} color={c.fg} lines={2} style={lift(c)}>{c.oshi.name}</T>
        {c.count ? <RuleText ctx={c} size={13.5} color={c.fg} spacing={0.6} style={lift(c)}>{c.count}</RuleText> : null}
      </View>
    );
  },
};

const polaroid: Layers = {
  body: (c) => {
    const { u } = c;
    return (
      <View style={[fill, center]}>
        {/* 下に重なるもう1枚 */}
        <View style={{ position: 'absolute', width: u(244), height: u(290), borderRadius: u(4), backgroundColor: '#F6F1EA', transform: [{ rotate: '5deg' }, { translateX: u(8) }], shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: u(8), shadowOffset: { width: 0, height: u(4) } }} />
        <View style={{ backgroundColor: '#FFFFFF', padding: u(13), paddingBottom: u(8), borderRadius: u(4), transform: [{ rotate: '-3deg' }], shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: u(12), shadowOffset: { width: 0, height: u(7) }, gap: u(6) }}>
          <View style={[fill, { borderRadius: u(4), overflow: 'hidden' }]}><Texture src={TX.paper} opacity={0.35} /></View>
          <View>
            <Pic ctx={c} w={u(220)} h={u(220)} />
            {/* フィルムのつやと、くぼんだふち */}
            <LinearGradient colors={['#FFFFFF38', '#FFFFFF00', '#FFFFFF00', '#FFFFFF1C']} locations={[0, 0.32, 0.7, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
            <View style={[fill, { borderWidth: u(1), borderColor: '#0000001F' }]} />
          </View>
          <View style={{ alignItems: 'center' }}>
            <T ctx={c} size={19} width={214} color="#2B2233" weight="800">{c.anniversary ? c.sub || c.anniversary.title : c.oshi.name}</T>
            <T ctx={c} size={11.5} width={214} color="#7A6E85" weight="600">{c.anniversary ? `${c.oshi.name} · ${ymd(c.date)}` : ymd(c.date)}</T>
          </View>
        </View>
        <Tape w={u(96)} color={lighten(c.colors[0], 0.35)} style={{ top: u(18), transform: [{ rotate: '-8deg' }] }} />
        {stickerImages(c.oshi.decor).slice(0, 2).map((n, i) => (
          <ItemImg key={n + i} name={n} size={u(56)} style={{ position: 'absolute', ...(i === 0 ? { top: u(14), right: u(20) } : { bottom: u(18), left: u(18) }) }} />
        ))}
      </View>
    );
  },
};

const ticket: Layers = {
  body: (c) => {
    const { u } = c;
    const ink = inkOf(c.colors[0]);
    const no = String(c.date.getTime() / 864e5 | 0).slice(-6);
    return (
      <View style={{ flex: 1, padding: u(13) }}>
        <View style={{ flex: 1, borderRadius: u(12), shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: u(9), shadowOffset: { width: 0, height: u(5) } }}>
          <View style={{ flex: 1, flexDirection: 'row', backgroundColor: '#FFFDF8', borderRadius: u(12), overflow: 'hidden' }}>
            <Texture src={TX.paper} opacity={0.4} />
            <LinearGradient colors={[c.colors[0], c.colors[c.colors.length - 1]]} style={{ width: u(11) }} />
            <View style={{ flex: 1, paddingHorizontal: u(13), paddingVertical: u(11), justifyContent: 'space-between' }}>
              <T ctx={c} size={11.5} width={188} color={ink} spacing={2} align="left">{c.head}</T>
              <View>
                <T ctx={c} size={27} width={188} color="#2B2233" align="left" lines={2}>{c.oshi.name}</T>
                <T ctx={c} size={12.5} width={188} color="#2B2233" weight="700" align="left">{c.anniversary?.title ?? '推し活チケット'}</T>
              </View>
              <View style={{ flexDirection: 'row', gap: u(12) }}>
                {[['DATE', ymd(c.date)], ['SEAT', '最前列'], ['No.', no]].map(([a, b]) => (
                  <View key={a}>
                    <Text allowFontScaling={false} style={{ color: '#A79BB0', fontSize: u(6.5), fontWeight: '800', letterSpacing: u(0.8) }}>{a}</Text>
                    <Text allowFontScaling={false} style={[{ color: '#2B2233', fontSize: u(10), lineHeight: u(14), fontWeight: '800' }, c.F]}>{b}</Text>
                  </View>
                ))}
              </View>
            </View>
            {/* 切り取り線（丸い穴の列） */}
            <View style={{ width: u(6), alignItems: 'center', justifyContent: 'space-evenly', paddingVertical: u(8) }}>
              {Array.from({ length: 15 }, (_, i) => <View key={i} style={{ width: u(3), height: u(3), borderRadius: u(3), backgroundColor: '#D3C7CF' }} />)}
            </View>
            <View style={{ width: u(110), alignItems: 'center', justifyContent: 'center', gap: u(6) }}>
              <Photo ctx={c} size={u(74)} radius={u(37)} />
              <T ctx={c} size={12.5} width={100} color="#2B2233" weight="800">{c.days === null ? 'ADMIT ONE' : c.days === 0 ? 'TODAY' : `あと${c.days}日`}</T>
              <Bars u={u} w={78} h={11} />
            </View>
          </View>
        </View>
      </View>
    );
  },
};

/** バーコード風の線（読み取れるものではない飾り） */
export function Bars({ u, w, h, color = '#2B2233' }: { u: Ctx['u']; w: number; h: number; color?: string }) {
  const seq = [2, 1, 1, 3, 1, 2, 1, 1, 2, 3, 1, 1, 2, 1, 3, 1, 1, 2, 1, 2, 1, 3, 1, 1, 2, 1, 1, 3, 2, 1, 1, 2, 1];
  const sum = seq.reduce((a, b) => a + b, 0);
  return (
    <View style={{ width: u(w), height: u(h), flexDirection: 'row' }}>
      {seq.map((n, i) => <View key={i} style={{ width: (u(w) * n) / sum, backgroundColor: i % 2 ? 'transparent' : color }} />)}
    </View>
  );
}

const header: Layers = {
  body: (c) => {
    const { u } = c;
    return (
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', paddingRight: u(24), gap: u(14) }}>
        {/* 左下はプロフィール画像が重なるので空けておく */}
        <View style={{ alignItems: 'flex-end' }}>
          <T ctx={c} size={25} width={214} color={c.fg} align="right" lines={2} style={lift(c)}>{c.oshi.name}</T>
          <T ctx={c} size={12} width={214} color={c.fg} weight="700" align="right" style={lift(c)}>{countOr(c, '推し活中')}</T>
        </View>
        <Photo ctx={c} size={u(84)} radius={u(42)} />
      </View>
    );
  },
};

const tcg: Layers = {
  body: (c) => {
    const { u } = c;
    const ink = inkOf(c.colors[0]);
    return (
      <View style={{ flex: 1, padding: u(12) }}>
        <View style={{ flex: 1, borderRadius: u(16), shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: u(10), shadowOffset: { width: 0, height: u(6) } }}>
          <LinearGradient colors={['#FFF6C9', '#F2C75C', '#FF9CC2', '#A99CF0', '#8EDCF0', '#FFF1B8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, borderRadius: u(16), padding: u(7) }}>
            <View style={{ flex: 1, borderRadius: u(10), overflow: 'hidden', borderWidth: u(1), borderColor: '#FFFFFFCC' }}>
              <LinearGradient colors={['#FFFFFF', lighten(c.colors[0], 0.86)]} style={fill} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: u(11), paddingTop: u(6) }}>
                <View><T ctx={c} size={19} width={182} color="#2B2233" align="left" lines={2}>{c.oshi.name}</T></View>
                <LinearGradient colors={['#FFF1B8', '#E3A92E', '#FFE9A3']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: u(6), paddingHorizontal: u(8), borderWidth: u(0.8), borderColor: '#FFFFFF' }}>
                  <Text allowFontScaling={false} style={{ color: '#5A3A00', fontSize: u(13), lineHeight: u(19), fontWeight: '900', fontStyle: 'italic' }}>SSR</Text>
                </LinearGradient>
              </View>
              <View style={{ marginHorizontal: u(9), marginTop: u(4), borderRadius: u(6), overflow: 'hidden' }}>
                <Pic ctx={c} w={u(242)} h={u(258)} />
                {/* 箔のもよう（ふちだけ） */}
                <LinearGradient colors={['#FFFFFF66', '#FFFFFF00', '#FFFFFF00', '#FFFFFF55']} locations={[0, 0.28, 0.72, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />
                <View style={[fill, { borderRadius: u(6), borderWidth: u(2), borderColor: '#F2C75C' }]} />
                <Glint s={u(40)} style={{ right: u(4), top: u(4) }} />
                <Glint s={u(24)} style={{ left: u(8), bottom: u(12) }} />
              </View>
              <View style={{ paddingHorizontal: u(12), paddingTop: u(5) }}>
                <T ctx={c} size={13.5} width={236} color={ink} weight="800" align="left">{`★ ${c.anniversary ? c.sub || c.anniversary.title : '最推し'}`}</T>
                <T ctx={c} size={11} width={236} color="#6B5F78" weight="600" align="left">{`${c.dateText ? `${c.dateText} · ` : ''}推しへの愛 ∞ / 尊さ MAX`}</T>
              </View>
              <View style={{ position: 'absolute', bottom: u(8), left: u(12), flexDirection: 'row', gap: u(4) }}>
                {c.oshi.colors.slice(0, 5).map((x, i) => <View key={i} style={{ width: u(12), height: u(12), borderRadius: u(6), backgroundColor: x, borderWidth: u(1), borderColor: '#FFFFFF' }} />)}
              </View>
            </View>
          </LinearGradient>
        </View>
      </View>
    );
  },
};

const magazine: Layers = {
  body: (c) => {
    const { u, w, h } = c;
    const issue = `${c.date.getFullYear()}.${c.date.getMonth() + 1}`;
    return (
      <View style={fill}>
        <Pic ctx={c} w={w} h={h} />
        <LinearGradient colors={['#00000073', '#00000000']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: u(120) }} />
        <LinearGradient colors={['#00000000', '#000000B8']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: u(210) }} />
        {c.fx}
        <Text allowFontScaling={false} numberOfLines={1} style={[{ position: 'absolute', left: u(12), top: u(2), color: '#FFFFFF', fontSize: u(94), lineHeight: u(108), fontWeight: '900', letterSpacing: -u(3), textShadowColor: '#0007', textShadowRadius: u(9) }, c.F]}>OSHI</Text>
        <View style={{ position: 'absolute', left: u(16), right: u(16), top: u(104), flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: u(10), fontWeight: '800', letterSpacing: u(1.6) }}>{issue}  SPECIAL ISSUE</Text>
          <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontSize: u(10), fontWeight: '800', letterSpacing: u(1.6) }}>永久保存版</Text>
        </View>
        <View style={{ position: 'absolute', left: u(16), bottom: u(24) }}>
          <View style={{ alignSelf: 'flex-start', backgroundColor: c.colors[0], paddingHorizontal: u(8), paddingVertical: u(2) }}>
            <Text allowFontScaling={false} style={[{ color: readableTextColor(c.colors[0]), fontSize: u(12), lineHeight: u(17), fontWeight: '900' }, c.F]}>巻頭大特集</Text>
          </View>
          <T ctx={c} size={36} width={236} color="#FFFFFF" align="left" lines={2} style={{ textShadowColor: '#0008', textShadowRadius: u(6) }}>{c.oshi.name}</T>
          <T ctx={c} size={13} width={236} color="#FFE98A" weight="800" align="left">{countOr(c, '推しのすべて、全部見せます')}</T>
          <Text allowFontScaling={false} style={[{ color: '#FFFFFFDD', fontSize: u(9.5), lineHeight: u(15), fontWeight: '600' }, c.F]}>1万字インタビュー ／ 撮りおろしグラビア</Text>
        </View>
        <View style={{ position: 'absolute', right: u(12), bottom: u(28), backgroundColor: '#FFFFFF', padding: u(4) }}><Bars u={u} w={34} h={22} /></View>
      </View>
    );
  },
};

const uchiwa: Layers = {
  body: (c) => {
    const { u } = c;
    const bday = c.anniversary?.kind === 'birthday';
    const ink = inkOf(c.colors[0]);
    const word = (t: string, size: number, col: string) => (
      <View>
        {/* 切り文字: 太い白ふちと、その外の色ふち */}
        {[[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].map(([x, y], i) => (
          <View key={i} style={{ position: 'absolute', left: u(x * 3.4), top: u(y * 3.4) }}><T ctx={c} size={size} width={262} color="#FFFFFF" lines={2}>{t}</T></View>
        ))}
        <T ctx={c} size={size} width={262} color={col} lines={2} style={{ textShadowColor: '#0003', textShadowRadius: u(1), textShadowOffset: { width: u(1.5), height: u(2) } }}>{t}</T>
      </View>
    );
    return (
      <View style={[fill, center]}>
        <View style={{ position: 'absolute', bottom: u(6), width: u(24), height: u(74), backgroundColor: '#F3E9DA', borderRadius: u(9), borderWidth: u(1), borderColor: '#D9C9B0' }} />
        <View style={{ width: u(306), height: u(306), borderRadius: u(153), marginTop: -u(26), shadowColor: '#000', shadowOpacity: 0.32, shadowRadius: u(13), shadowOffset: { width: 0, height: u(7) }, backgroundColor: '#1A1524' }}>
          <LinearGradient colors={['#2A2238', '#0E0B16']} style={[fill, { borderRadius: u(153) }]} />
          <View style={[fill, { margin: u(5), borderRadius: u(150), borderWidth: u(5), borderColor: c.colors[0] }]} />
          <View style={[fill, { margin: u(13), borderRadius: u(150), borderWidth: u(1.5), borderColor: '#FFFFFF99' }]} />
          <SoftGlow color={c.colors[0]} style={{ left: u(20), top: u(20), width: u(266), height: u(266), opacity: 0.55 }} />
          <View style={[fill, center, { gap: 0 }]}>
            {word(bday ? 'おめでとう' : 'こっちみて', 50, readableTextColor(c.colors[0]) === '#FFFFFF' ? lighten(c.colors[0], 0.1) : ink)}
            {word(c.oshi.name, 42, '#E8397F')}
            {word(bday ? 'だいすき' : 'ピースして', 38, readableTextColor(c.colors[0]) === '#FFFFFF' ? lighten(c.colors[0], 0.1) : ink)}
          </View>
          <Glint s={u(38)} style={{ right: u(34), top: u(34) }} />
          <Glint s={u(26)} style={{ left: u(36), bottom: u(46) }} />
        </View>
      </View>
    );
  },
};

const neon: Layers = {
  base: (c) => (
    <>
      {night(c)}
      {/* 光がにじむ壁 */}
      <SoftGlow color={c.colors[0]} style={{ left: -c.w * 0.2, top: -c.h * 0.25, width: c.w * 1.4, height: c.h * 1.3, opacity: 0.4 }} />
      <Texture src={TX.paper} opacity={0.5} />
    </>
  ),
  veil: dim('A8'),
  body: (c) => {
    const { u } = c;
    const a = lighten(c.colors[0], 0.12);
    const b = lighten(c.colors[c.colors.length - 1], 0.3);
    const glow = (col: string, r: number) => ({ textShadowColor: col, textShadowRadius: u(r), textShadowOffset: { width: 0, height: 0 } });
    return (
      <View style={[fill, center, { gap: u(9) }]}>
        <View style={{ width: u(164), height: u(164), alignItems: 'center', justifyContent: 'center' }}>
          <SoftGlow color={a} style={{ left: -u(42), top: -u(42), width: u(248), height: u(248), opacity: 1 }} />
          {[[0, 5, a, 1], [6, 2, b, 0.85]].map(([m, bw, col, o]) => (
            <View key={String(m)} style={[fill, { margin: u(Number(m)), borderRadius: u(82), borderWidth: u(Number(bw)), borderColor: String(col), opacity: Number(o), shadowColor: String(col), shadowOpacity: 1, shadowRadius: u(12), shadowOffset: { width: 0, height: 0 } }]} />
          ))}
          <View style={[fill, { margin: u(1.7), borderRadius: u(82), borderWidth: u(1.6), borderColor: '#FFFFFFE6' }]} />
          <Pic ctx={c} w={u(140)} h={u(140)} style={{ borderRadius: u(70) }} />
        </View>
        <View>
          <View style={{ position: 'absolute' }}><T ctx={c} size={34} width={292} color={a} lines={2} style={glow(a, 18)}>{c.oshi.name}</T></View>
          <T ctx={c} size={34} width={292} color="#FFFFFF" lines={2} style={glow(a, 8)}>{c.oshi.name}</T>
        </View>
        <T ctx={c} size={16} width={280} color={b} weight="800" spacing={1} style={glow(b, 9)}>{countOr(c, 'LOVE FOREVER')}</T>
      </View>
    );
  },
};

const film: Layers = {
  base: () => <LinearGradient colors={['#2A2522', '#171412', '#221E1B']} style={fill} />,
  veil: dim('B8'),
  body: (c) => {
    const { u } = c;
    const views = [{ zoom: 1.9, y: -0.55 }, {}, { zoom: 1.35, x: 0.35 }];
    return (
      <View style={[fill, { justifyContent: 'center' }]}>
        {[0, 1].map((row) => (
          <View key={row} style={{ position: 'absolute', left: 0, right: 0, [row ? 'bottom' : 'top']: u(7), flexDirection: 'row', justifyContent: 'space-around' }}>
            {Array.from({ length: 15 }, (_, i) => <View key={i} style={{ width: u(11), height: u(8.5), borderRadius: u(2), backgroundColor: '#FFF6E6', opacity: 0.92 }} />)}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: u(7), justifyContent: 'center', marginTop: -u(6) }}>
          {views.map((v, i) => (
            <View key={i} style={{ borderRadius: u(3), overflow: 'hidden' }}>
              <Pic ctx={c} w={u(111)} h={u(140)} view={{ ...c.view, ...v, zoom: (v.zoom ?? 1) * c.view.zoom }} />
              <LinearGradient colors={i === 0 ? ['#FFB46C33', '#FF7A3C1A'] : i === 2 ? ['#6CC4FF26', '#1E3A8A22'] : ['#FFFFFF14', '#00000014']} style={fill} />
              <LinearGradient colors={['#00000000', '#00000066']} locations={[0.6, 1]} style={fill} />
            </View>
          ))}
        </View>
        <View style={{ position: 'absolute', left: u(16), right: u(16), bottom: u(33.5) }}>
          <View style={{ position: 'absolute', left: 0, bottom: 0 }}><T ctx={c} size={17} width={215} color="#FFFFFF" align="left" style={{ textShadowColor: '#000A', textShadowRadius: u(4) }}>{c.oshi.name}</T></View>
          <View style={{ position: 'absolute', right: 0, bottom: 0 }}><T ctx={c} size={11} width={108} color="#FFE2B0" weight="700" align="right">{c.anniversary?.title ?? ymd(c.date)}</T></View>
        </View>
        {/* フィルムの刻印 */}
        <View style={{ position: 'absolute', left: u(18), right: u(18), bottom: u(18), flexDirection: 'row', justifyContent: 'space-between' }}>
          {['▷ 12', 'OSHI 400', '▷ 13', `’${ymd(c.date).slice(2, 7).replace('.', ' ')}`, '▷ 14'].map((t) => <Text key={t} allowFontScaling={false} style={{ color: '#F0A24A', fontSize: u(7), fontWeight: '800', letterSpacing: u(0.8) }}>{t}</Text>)}
        </View>
      </View>
    );
  },
};

const letter: Layers = {
  base: (c) => <LinearGradient colors={[lighten(c.colors[0], 0.55), lighten(c.colors[c.colors.length - 1], 0.4)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={fill} />,
  body: (c) => {
    const { u } = c;
    const ink = '#4B3D33';
    const text = `${c.anniversary ? `${c.sub || c.anniversary.title}。` : ''}いつも元気と笑顔をありがとう。出会えて本当に幸せです。これからもずっと応援しています！`;
    return (
      <View style={[fill, center]}>
        <View style={{ width: u(284), height: u(362), backgroundColor: '#FFFDF6', borderRadius: u(4), shadowColor: '#3A2418', shadowOpacity: 0.3, shadowRadius: u(12), shadowOffset: { width: 0, height: u(6) }, transform: [{ rotate: '-0.8deg' }] }}>
          <View style={[fill, { borderRadius: u(4), overflow: 'hidden' }]}>
            <Texture src={TX.paper} opacity={0.8} />
            <View style={{ position: 'absolute', left: u(8), right: u(8), top: u(8), bottom: u(8), borderWidth: u(1), borderColor: lighten(c.colors[0], 0.35), borderRadius: u(2) }} />
          </View>
          {Array.from({ length: 9 }, (_, i) => <View key={i} style={{ position: 'absolute', left: u(26), right: u(26), top: u(94 + i * 26), height: Math.max(1, u(0.7)), backgroundColor: '#D9C7AE' }} />)}
          <View style={{ position: 'absolute', left: u(26), top: u(30), height: u(42), justifyContent: 'center' }}><T ctx={c} size={23} width={232} color={ink} weight="800" align="left" lines={2}>{`${c.oshi.name}へ`}</T></View>
          <Text allowFontScaling={false} style={[{ position: 'absolute', left: u(27), right: u(26), top: u(70), color: ink, fontSize: u(15), lineHeight: u(26), fontWeight: '500' }, c.F]}>{text}</Text>
          <View style={{ position: 'absolute', left: u(26), bottom: u(24) }}>
            <Text allowFontScaling={false} style={[{ color: '#8A7A68', fontSize: u(11.5), lineHeight: u(18) }, c.F]}>{ymd(c.date)}</Text>
            <Text allowFontScaling={false} style={[{ color: ink, fontSize: u(13), lineHeight: u(20), fontWeight: '700' }, c.F]}>あなたのファンより ♡</Text>
          </View>
          <View style={{ position: 'absolute', right: u(20), bottom: u(20), transform: [{ rotate: '5deg' }] }}><Photo ctx={c} size={u(88)} radius={u(10)} /></View>
        </View>
        <Tape w={u(104)} color={lighten(c.colors[0], 0.3)} style={{ top: u(6), transform: [{ rotate: '3deg' }] }} />
      </View>
    );
  },
};

const story: Layers = {
  body: (c) => {
    const { u } = c;
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <View style={{ marginTop: u(40) }}><RuleText ctx={c} size={12.5} color={c.fg} style={lift(c)}>{ymd(c.date)}</RuleText></View>
        <View style={{ marginTop: u(12), borderRadius: u(24), backgroundColor: '#FFFFFF', padding: u(5), shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: u(14), shadowOffset: { width: 0, height: u(8) } }}>
          <Pic ctx={c} w={u(220)} h={u(268)} style={{ borderRadius: u(19) }} />
        </View>
        <View style={{ marginTop: -u(17), backgroundColor: '#FFFFFF', borderRadius: u(99), paddingHorizontal: u(14), paddingVertical: u(5), shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: u(6), shadowOffset: { width: 0, height: u(3) } }}>
          <T ctx={c} size={14.5} width={180} color="#2B2233">{countOr(c, '今日も推しが尊い')}</T>
        </View>
        <View style={{ marginTop: u(14) }}><T ctx={c} size={34} width={244} color={c.fg} lines={2} style={lift(c)}>{c.oshi.name}</T></View>
      </View>
    );
  },
};

const icon: Layers = {
  body: (c) => {
    const { u } = c;
    return (
      <View style={[fill, center]}>
        <Photo ctx={c} size={u(236)} radius={u(118)} />
        <View style={{ position: 'absolute', bottom: u(17) }}>
          <Ribbon c={c} w={150} size={16} bg={['#FFFFFF', '#FFF3F8']} ink={inkOf(c.colors[0])}>{`${c.oshi.name}推し`}</Ribbon>
        </View>
      </View>
    );
  },
};

const bday: Layers = {
  body: (c) => {
    const { u } = c;
    const flags = [c.colors[0], '#FFFFFF', c.colors[c.colors.length - 1], '#FFE27A'];
    const item = (name: string, s: number, pos: ViewStyle) => (
      <View style={{ position: 'absolute', ...pos }}>
        <SoftGlow color="#000000" style={{ left: u(s * 0.08), top: u(s * 0.8), width: u(s * 0.84), height: u(s * 0.28), opacity: 0.35 }} />
        <ItemImg name={name} size={u(s)} />
      </View>
    );
    return (
      <View style={[fill, center, { gap: u(5) }]}>
        {/* ガーランド */}
        {Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          return <View key={i} style={{ position: 'absolute', left: u(-4 + t * 312), top: u(-2 + Math.sin(t * Math.PI) * 22), width: 0, height: 0, borderLeftWidth: u(9), borderRightWidth: u(9), borderTopWidth: u(20), borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: flags[i % 4], transform: [{ rotate: `${Math.cos(t * Math.PI) * 12}deg` }] }} />;
        })}
        <View style={{ marginTop: u(30) }}><T ctx={c} size={30} width={290} color={c.fg} spacing={0.6} style={lift(c)}>Happy Birthday</T></View>
        <Photo ctx={c} size={u(158)} radius={u(79)} />
        <View style={{ marginTop: u(3) }}><T ctx={c} size={24} width={196} color={c.fg} lines={2} style={lift(c)}>{c.oshi.name}</T></View>
        <T ctx={c} size={13} width={174} color={c.fg} weight="800" style={lift(c)}>{c.anniversary?.kind === 'birthday' ? c.sub : c.dateText || 'おめでとう！'}</T>
        {item('birthday_cake', 64, { bottom: u(12), left: u(6) })}
        {item('wrapped_gift', 54, { bottom: u(14), right: u(8) })}
        <ItemImg name="balloon" size={u(66)} style={{ position: 'absolute', top: u(112), right: u(2) }} />
        <ItemImg name="party_popper" size={u(46)} style={{ position: 'absolute', top: u(118), left: u(12) }} />
      </View>
    );
  },
};

const stage: Layers = {
  base: (c) => <LinearGradient colors={['#0E0B1E', darken(c.colors[0], 0.7), '#0E0B1E']} style={fill} />,
  veil: dim('8C'),
  body: (c) => {
    const { u, w, h } = c;
    const a = lighten(c.colors[0], 0.35);
    return (
      <View style={[fill, { alignItems: 'center' }]}>
        <SoftRays x={w / 2} y={-h * 0.06} len={h * 1.02} width={w * 0.2} colors={[a, '#FFFFFF', lighten(c.colors[c.colors.length - 1], 0.45)]} angles={[-52, -36, -20, 0, 20, 36, 52]} opacity={0.5} />
        <SoftGlow color={a} style={{ left: w * 0.1, top: h * 0.08, width: w * 0.8, height: h * 0.62, opacity: 0.75 }} />
        {/* 照明のバー */}
        <LinearGradient colors={['#4A4560', '#1E1A30']} style={{ position: 'absolute', top: u(10), left: 0, right: 0, height: u(7) }} />
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={{ position: 'absolute', top: u(15), left: u(20 + i * 43), width: u(18), height: u(18), borderRadius: u(9), backgroundColor: '#17132A', alignItems: 'center', justifyContent: 'center' }}>
            <SoftGlow color={i % 2 ? '#FFFFFF' : a} style={{ left: -u(14), top: -u(12), width: u(46), height: u(46) }} />
            <View style={{ width: u(9), height: u(9), borderRadius: u(5), backgroundColor: '#FFFFFF' }} />
          </View>
        ))}
        {/* 床と、照り返し */}
        <LinearGradient colors={['#3A3060', '#141026']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: u(76) }} />
        <View style={{ position: 'absolute', bottom: u(75), left: 0, right: 0, height: u(1.6), backgroundColor: a }} />
        <SoftGlow color={a} style={{ left: w * 0.12, top: h - u(82), width: w * 0.76, height: u(76), opacity: 0.8 }} />
        <View style={{ marginTop: u(66) }}><Photo ctx={c} size={u(170)} radius={u(85)} /></View>
        <View style={{ marginTop: u(12) }}><T ctx={c} size={30} width={290} color="#FFFFFF" lines={2} style={{ textShadowColor: c.colors[0], textShadowRadius: u(12) }}>{c.oshi.name}</T></View>
        <T ctx={c} size={14} width={280} color={lighten(c.colors[0], 0.55)} weight="800" spacing={1}>{countOr(c, 'ON STAGE')}</T>
        <ItemImg name="microphone" size={u(62)} style={{ position: 'absolute', bottom: u(20), left: u(16), transform: [{ rotate: '-20deg' }] }} />
        <ItemImg name="glowing_star" size={u(44)} style={{ position: 'absolute', bottom: u(28), right: u(20) }} />
      </View>
    );
  },
};

const ryuseiWith = (wall: boolean): Layers => ({
  body: (c) => {
    const { u, w, h } = c;
    const px = wall ? 75 : 120;
    const py = wall ? 185 : 78;
    const ring = wall ? { x: 40, y: 150, s: 220 } : { x: 80, y: 38, s: 230 };
    return (
      <View style={fill}>
        <LinearGradient colors={CHARA.theme.bg as G} start={{ x: 0.6, y: 0 }} end={{ x: 0.4, y: 1 }} style={fill} />
        <SoftGlow color={CHARA.color} style={{ left: u(ring.x - 90), top: u(ring.y - 90), width: u(ring.s + 180), height: u(ring.s + 180), opacity: 0.6 }} />
        {Array.from({ length: Math.ceil(w / u(30)) }, (_, i) => <View key={`v${i}`} style={{ position: 'absolute', top: 0, bottom: 0, left: u(i * 30), width: Math.max(1, u(0.7)), backgroundColor: '#3FB4FF1C' }} />)}
        {Array.from({ length: Math.ceil(h / u(30)) }, (_, i) => <View key={`h${i}`} style={{ position: 'absolute', left: 0, right: 0, top: u(i * 30), height: Math.max(1, u(0.7)), backgroundColor: '#3FB4FF1C' }} />)}
        {[[0, 4, CHARA.theme.glow], [9, 1, '#BFE3FF']].map(([m, bw, col]) => (
          <View key={String(m)} style={{ position: 'absolute', left: u(ring.x + Number(m)), top: u(ring.y + Number(m)), width: u(ring.s - Number(m) * 2), height: u(ring.s - Number(m) * 2), borderRadius: u(120), borderWidth: u(Number(bw)), borderColor: String(col), shadowColor: CHARA.color, shadowOpacity: 1, shadowRadius: u(16), shadowOffset: { width: 0, height: 0 } }} />
        ))}
        <View style={{ position: 'absolute', left: u(px), top: u(py) }}><Photo ctx={c} size={u(150)} radius={u(75)} /></View>
        <SoftGlow color="#000814" style={{ left: u(wall ? 150 : 6), top: u(wall ? 490 : 312), width: u(124), height: u(34), opacity: 0.8 }} />
        <Image source={CHARA_IMAGES.ryusei_chibi} style={{ position: 'absolute', left: u(wall ? 150 : 6), top: u(wall ? 330 : 150), width: u(120), height: u(182) }} contentFit="contain" />
        {c.fx}
        <View style={{ position: 'absolute', left: u(16), right: u(16), bottom: u(wall ? 70 : 26), alignItems: wall ? 'center' : 'flex-end' }}>
          <T ctx={c} size={27} width={wall ? 268 : 196} color="#FFFFFF" align={wall ? 'center' : 'right'} lines={2} style={{ textShadowColor: CHARA.color, textShadowRadius: u(12) }}>{c.oshi.name}</T>
          <T ctx={c} size={13.5} width={wall ? 268 : 196} color={CHARA.theme.text} weight="800" align={wall ? 'center' : 'right'} style={{ textShadowColor: CHARA.color, textShadowRadius: u(8) }}>{countOr(c, CHARA.catch)}</T>
          <Text allowFontScaling={false} style={[{ color: '#7FCAFF', fontSize: u(9.5), lineHeight: u(15), letterSpacing: u(3) }, c.F]}>with {CHARA.shortName}</Text>
        </View>
        <Glint s={u(30)} style={{ left: u(wall ? 30 : 262), top: u(wall ? 140 : 40) }} color="#BFE3FF" />
      </View>
    );
  },
});

export const BASIC: Partial<Record<TemplateKind, Layers>> = {
  celebrate,
  countdown,
  wallpaper,
  polaroid,
  ticket,
  header,
  tcg,
  magazine,
  uchiwa,
  neon,
  film,
  letter,
  story,
  icon,
  bday,
  stage,
  ryusei: ryuseiWith(false),
  'ryusei-wall': ryuseiWith(true),
};
