// ガチャの結果・図鑑の拡大表示の下に出す「装備する」の欄。
// いまの見た目を小さく映し、押すとその場で変わる。もう一度押すと元に戻る
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';

import { FramedPhoto, ItemImg } from '@/components/decor';
import { BackgroundArt, EffectArt, useReduceMotion } from '@/components/decor-art';
import { themeColors } from '@/components/home-parts';
import { StageThumb } from '@/components/home-stage';
import { fontStyle, TemplateThumb } from '@/components/templates';
import { OshiAvatar } from '@/components/ui';
import { WidgetCard } from '@/components/widget-card';
import { CHARA } from '@/lib/chara';
import { gradientColors } from '@/lib/colors';
import { areaLabel, canUndo, equip, equipArea, equippedNote, equipState, freshSpots, homeOshiOf, homeThemeOf, roomOf, spotLabel, unequip, type EquipArea, type EquipLog, type EquipState } from '@/lib/equip';
import { useAppFont } from '@/lib/fonts';
import { gachaItemById, type GachaItem } from '@/lib/gacha/catalog';
import { altarFor, newGachaState } from '@/lib/gacha/engine';
import { itemArt, itemById } from '@/lib/items';
import { FLOORS } from '@/lib/room3d';
import { isStage } from '@/lib/stages';
import { useStore } from '@/lib/store';
import { TEMPLATES } from '@/lib/studio';
import { T } from '@/lib/theme';
import type { AppData, Oshi } from '@/lib/types';
import { isWidgetSkin } from '@/lib/widget-skin';
import { widgetPalette } from '@/lib/widget-sync';

import { sfx } from './holo';
import { CARD_RATIO, GachaItemView, photoUri, type GachaOshi } from './items';

export type EquipSession = {
  data: AppData;
  oshiId: string;
  stateOf: (item: GachaItem) => EquipState;
  undoable: (item: GachaItem) => boolean;
  /** 装備する。to は祭壇の枠 */
  put: (item: GachaItem, to?: number) => void;
  /** 元に戻す（この画面で装備した物でなければ外す） */
  off: (item: GachaItem) => void;
};

/** oshiId: 推しのグッズを引いた推し（祭壇はこの推しのもの） */
export function useEquip(oshiId: string): EquipSession {
  const { data, update } = useStore();
  const [log, setLog] = useState<EquipLog>({});
  // 続けて押したときも、いつも最新の記録から計算する
  const latest = useRef(log);
  const run = (step: (d: AppData, l: EquipLog) => { data: AppData; log: EquipLog }) => {
    let changed = false;
    update((d) => {
      const r = step(d, latest.current);
      changed = r.data !== d;
      latest.current = r.log;
      return r.data;
    });
    setLog(latest.current);
    return changed;
  };
  return {
    data,
    oshiId,
    stateOf: (item) => equipState(data, item, oshiId, freshSpots(log, equipArea(item), oshiId)),
    undoable: (item) => canUndo(data, log, item, oshiId),
    put: (item, to) => {
      if (!run((d, l) => equip(d, l, item, oshiId, to))) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      sfx('flip', 0.5);
    },
    off: (item) => {
      if (run((d, l) => unequip(d, l, item, oshiId))) Haptics.selectionAsync().catch(() => {});
    },
  };
}

/** 欄の高さ。カードの大きさを決めるときに使う（文字の大きさの上限は DOCK_FONT） */
export const dockHeight = (area: EquipArea) => (area === 'altar' ? 138 : 84);
const DOCK_FONT = 1.15;
const PIC = 60;

/** armed: 開いた直後の続けたタップで装備されないよう、少しの間だけ false */
export function EquipDock({ item, oshi, session, armed, width }: { item: GachaItem; oshi?: GachaOshi; session: EquipSession; armed: boolean; width: number }) {
  const { data, oshiId } = session;
  const st = session.stateOf(item);
  const label = areaLabel(data, st.area, oshiId);
  const verb = st.area === 'altar' || st.area === 'room' ? '飾る' : '装備する';
  const undo = st.on && session.undoable(item);
  // 「元に戻す」が使えるのは、この画面を閉じるまで
  const note = st.on
    ? `${equippedNote(data, st)}${undo ? '。あとで図鑑から外せます' : ''}`
    : st.blocked === 'full'
      ? '置き場所がいっぱいです。模様替えで空けると飾れます'
      : st.blocked === 'no-oshi'
        ? '推しを登録すると使えます'
        : st.blocked
          ? 'まだ持っていません'
          : st.replaces
            ? `いまの「${st.replaces}」と入れかえます`
            : st.area === 'altar' || st.area === 'room'
              ? '空いている場所に飾ります'
              : 'タップですぐに変わります';

  return (
    <View style={{ width, minHeight: dockHeight(st.area), borderRadius: 18, padding: 11, gap: 9, justifyContent: 'center', backgroundColor: '#0E1B3AF2', borderWidth: 1, borderColor: st.on ? '#8EF0C4' : '#FFFFFF33' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        {st.area === 'altar' ? null : (
          <Pop on={st.on}>
            <Preview area={st.area} item={item} data={data} on={st.on} />
          </Pop>
        )}
        <View accessible accessibilityLiveRegion="polite" style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={1} maxFontSizeMultiplier={DOCK_FONT} style={{ color: '#FFF', fontWeight: '900', fontSize: 13 }}>
            {label}
          </Text>
          <Text numberOfLines={3} maxFontSizeMultiplier={DOCK_FONT} style={{ color: st.on ? '#8EF0C4' : '#BFE3FF', fontWeight: '700', fontSize: 11, lineHeight: 15 }}>
            {st.on ? `✓ ${note}` : note}
          </Text>
        </View>
        {st.blocked ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={st.on ? `${item.name}を${undo ? '元に戻す' : '外す'}` : `${item.name}を${label}に${verb}`}
            disabled={!armed}
            onPress={() => (st.on ? session.off(item) : session.put(item))}
            hitSlop={6}
            style={({ pressed }) => ({ borderRadius: 999, minWidth: 84, minHeight: 42, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: st.on ? '#FFFFFF1F' : T.accent, borderWidth: 1, borderColor: st.on ? '#FFFFFF55' : T.accent, opacity: pressed ? 0.7 : 1 })}>
            <Text maxFontSizeMultiplier={DOCK_FONT} style={{ color: '#FFF', fontWeight: '900', fontSize: 14 }}>
              {st.on ? (undo ? '元に戻す' : '外す') : verb}
            </Text>
          </Pressable>
        )}
      </View>
      {st.area === 'altar' ? <AltarRow item={item} oshi={oshi} session={session} armed={armed} at={st.at} width={width - 24} /> : null}
    </View>
  );
}

/** 祭壇の9枠。いま置いてある物が見え、枠をタップするとその場所に置ける */
function AltarRow({ item, oshi, session, armed, at, width }: { item: GachaItem; oshi?: GachaOshi; session: EquipSession; armed: boolean; at?: number | string; width: number }) {
  const ids = altarFor(session.data.gacha ?? newGachaState(), session.oshiId);
  const w = Math.min(40, (width - 3 * 6 - 8 * 2) / 9);
  const h = w * 1.3;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {[0, 1, 2].map((row) => (
        <View key={row} style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {[0, 1, 2].map((col) => {
              const i = row * 3 + col;
              const it = gachaItemById(ids[i] ?? undefined);
              const me = i === at;
              const cell = (
                <Pressable
                  key={col}
                  accessibilityRole="button"
                  accessibilityState={{ selected: me }}
                  accessibilityLabel={`${spotLabel(i)}、${it?.name ?? '空き'}${me ? '' : `。ここに${item.name}を飾る`}`}
                  disabled={!armed || me}
                  onPress={() => session.put(item, i)}
                  hitSlop={{ top: 8, bottom: 12, left: 1, right: 1 }}
                  style={{ width: w, height: h, borderRadius: 7, borderWidth: me ? 2 : 1, borderColor: me ? '#8EF0C4' : '#FFFFFF33', backgroundColor: me ? '#8EF0C433' : '#FFFFFF12', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                  {it ? <GachaItemView item={it} oshi={oshi} w={(h - 5) / CARD_RATIO} bare /> : <Text allowFontScaling={false} style={{ color: '#FFFFFF77', fontSize: 14 }}>＋</Text>}
                </Pressable>
              );
              return me ? (
                <Pop key={col} on>
                  {cell}
                </Pop>
              ) : (
                cell
              );
            })}
          </View>
          <Text allowFontScaling={false} style={{ color: '#FFFFFF99', fontSize: 9, fontWeight: '700' }}>
            {['上の段', '中の段', '下の段'][row]}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** 装備した瞬間に、ぽんとはずむ */
function Pop({ on, children }: { on: boolean; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(1));
  const reduce = useReduceMotion();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!on || reduce) return;
    v.setValue(0.8);
    Animated.spring(v, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true }).start();
  }, [on, reduce, v]);
  return <Animated.View style={{ transform: [{ scale: v }] }}>{children}</Animated.View>;
}

const SAMPLE: Oshi = { ...CHARA, createdAt: '' };
const fill = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
const box = { width: PIC, height: PIC, borderRadius: 12, overflow: 'hidden' } as const;

/** いまの見た目（装備すると、この絵がそのまま変わる） */
function Preview({ area, item, data, on }: { area: EquipArea; item: GachaItem; data: AppData; on: boolean }) {
  const oshi = homeOshiOf(data) ?? SAMPLE;
  if (area === 'bg' || area === 'stage' || area === 'font' || area === 'effect') return <MiniHome data={data} oshi={oshi} />;
  if (area === 'frame') return <FramedPhoto oshi={oshi} size={PIC} frameId={oshi.decor?.frame} />;
  if (area === 'widget') {
    const shown = data.oshis.find((o) => o.id === data.widgetOshiId) ?? oshi;
    if (isWidgetSkin(data.widgetItem)) return <WidgetCard id={data.widgetItem} oshi={shown} photo={photoUri(shown)} width={PIC} words={{ count: 'あと3日', title: '記念日' }} />;
    const pal = widgetPalette(data.widgetStyle, shown.colors);
    return (
      <LinearGradient colors={gradientColors(pal.colors)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[box, { padding: 7, justifyContent: 'space-between' }]}>
        <OshiAvatar oshi={shown} size={PIC * 0.34} />
        <Text allowFontScaling={false} style={{ color: pal.textColor, fontSize: 12, fontWeight: '900' }}>あと3日</Text>
      </LinearGradient>
    );
  }
  if (area === 'template') {
    const def = TEMPLATES.find((t) => t.item && t.item === data.studioTemplate) ?? TEMPLATES[0];
    return (
      <View style={{ width: PIC, height: PIC, alignItems: 'center', justifyContent: 'center' }}>
        <TemplateThumb key={def.kind} kind={def.kind} oshi={oshi} w={Math.min(PIC, (PIC * def.size.w) / def.size.h)} />
      </View>
    );
  }
  // マイホーム：壁と床の色に、置いた物（お部屋はその飾り）
  const room = roomOf(data);
  const deco = itemById(area === 'theme' ? room.theme : item.id);
  return (
    <View style={[box, { backgroundColor: room.wall, borderWidth: 1, borderColor: '#FFFFFF44' }]}>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: PIC * 0.28, backgroundColor: FLOORS.find((f) => f.id === room.floor)?.color }} />
      {area === 'theme' ? (
        (deco?.orn ?? []).slice(0, 2).map((o, i) => <ItemImg key={i} name={o} size={PIC * 0.34} style={{ position: 'absolute', top: PIC * (0.1 + i * 0.12), left: PIC * (0.12 + i * 0.42) }} />)
      ) : on ? (
        <ItemImg name={itemArt(deco?.id)} size={PIC * 0.66} style={{ position: 'absolute', left: PIC * 0.17, bottom: PIC * 0.1 }} />
      ) : (
        <View style={{ position: 'absolute', left: PIC * 0.22, bottom: PIC * 0.14, width: PIC * 0.56, height: PIC * 0.56, borderRadius: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#FFFFFF' }} />
      )}
    </View>
  );
}

/** ホームの小さな見本（背景・エフェクト・推し・文字） */
function MiniHome({ data, oshi }: { data: AppData; oshi: Oshi }) {
  const theme = homeThemeOf(data);
  const c = themeColors(theme, oshi);
  const font = fontStyle(useAppFont(theme.font));
  return (
    <LinearGradient colors={c.bg} style={[box, { alignItems: 'center', justifyContent: 'center', gap: 2, borderWidth: 1, borderColor: '#FFFFFF44' }]}>
      {theme.bgItem ? (
        <View key={theme.bgItem} style={fill}>
          <BackgroundArt id={theme.bgItem} colors={oshi.colors} />
        </View>
      ) : null}
      {theme.fxItem ? (
        <View key={`fx-${theme.fxItem}`} style={fill}>
          <EffectArt id={theme.fxItem} animated={false} colors={oshi.colors} />
        </View>
      ) : null}
      {isStage(theme.stageItem) ? <StageThumb key={theme.stageItem} id={theme.stageItem} w={PIC} style={{ position: 'absolute', left: 0, top: PIC * 0.03 }} /> : null}
      <OshiAvatar oshi={oshi} size={PIC * 0.48} />
      <Text allowFontScaling={false} numberOfLines={1} style={[{ color: c.text, fontSize: 12, lineHeight: 17, fontWeight: '900' }, font]}>
        あと3日
      </Text>
    </LinearGradient>
  );
}

/** 飾っている・使っている物につける印（10回の一覧） */
export function EquippedMark({ size }: { size: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -4, bottom: -4, width: size, height: size, borderRadius: size, backgroundColor: '#1FAE7A', borderWidth: 1.5, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' }}>
      <Text allowFontScaling={false} style={{ color: '#FFF', fontSize: size * 0.55, fontWeight: '900' }}>
        ✓
      </Text>
    </View>
  );
}

/** key（開いたカード）が変わってから ms の間は false。連打で装備されるのを防ぐ */
export function useArmed(key: string | number | null, ms: number): boolean {
  const [ready, setReady] = useState<string | number | null>(null);
  useEffect(() => {
    if (key === null) return;
    const t = setTimeout(() => setReady(key), ms);
    return () => {
      clearTimeout(t);
      setReady(null);
    };
  }, [key, ms]);
  return key !== null && ready === key;
}
