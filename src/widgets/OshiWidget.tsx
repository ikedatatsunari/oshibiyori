import { AccessoryWidgetBackground, HStack, Image, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  aspectRatio,
  clipShape,
  clipped,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  offset,
  opacity,
  padding,
  resizable,
  rotationEffect,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { SkinArt } from '../lib/widget-skin';

export type OshiWidgetEvent = { title: string; countdown: string; dateLabel: string; days: number };

export type OshiWidgetProps = {
  empty: boolean;
  name: string;
  colors: string[];
  textColor: string;
  photoUri: string;
  events: OshiWidgetEvent[];
  /** 着せ替えの絵。なければ colors のグラデーション。iPhone の保存場所（UserDefaults）は null を受け取るとアプリごと落ちるので、ないときは項目ごと省く */
  skin?: { s: SkinArt; m: SkinArt };
};

// ウィジェットは独立した環境で動くため、この関数の外の変数・関数は使えない
const OshiWidget = (props: OshiWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const bg = {
    type: 'linearGradient' as const,
    colors: props.colors.length >= 2 ? props.colors : [props.colors[0] ?? '#FF6FA5', '#FFE3EF'],
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 1, y: 1 },
  };

  if (props.empty) {
    return (
      <VStack modifiers={[containerBackground(bg, 'widget')]}>
        <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(props.textColor)]}>推しを登録しよう</Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle(props.textColor), opacity(0.8)]}>アプリを開いて記念日を追加</Text>
      </VStack>
    );
  }

  const first = props.events[0];
  const family = env.widgetFamily;

  // ── ロック画面（iOS 16+）。色は OS が単色に変換するので文字の濃淡だけで組む ──
  if (family === 'accessoryInline') {
    return (
      <Text modifiers={[containerBackground('#00000000', 'widget')]}>
        {props.empty || !first ? '推し日和' : first.days === 0 ? `🎉 今日は${props.name}の${first.title}` : `♡ ${props.name} ${first.title}まで${first.days}日`}
      </Text>
    );
  }
  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[containerBackground('#00000000', 'widget')]}>
        <AccessoryWidgetBackground />
        {props.empty || !first ? (
          <Image systemName="heart.fill" size={22} />
        ) : first.days === 0 ? (
          <VStack spacing={0}>
            <Image systemName="party.popper.fill" size={16} />
            <Text modifiers={[font({ size: 11, weight: 'bold' })]}>今日</Text>
          </VStack>
        ) : (
          <VStack spacing={-2}>
            <Text modifiers={[font({ size: 9, weight: 'semibold' })]}>あと</Text>
            <Text modifiers={[font({ size: 20, weight: 'heavy', design: 'rounded' }), minimumScaleFactor(0.5), lineLimit(1)]}>{`${first.days}`}</Text>
            <Text modifiers={[font({ size: 9, weight: 'semibold' })]}>日</Text>
          </VStack>
        )}
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[containerBackground('#00000000', 'widget')]}>
        <Text modifiers={[font({ size: 13, weight: 'bold' }), lineLimit(1)]}>{props.empty ? '推し日和' : `♡ ${props.name}`}</Text>
        {first ? (
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 20, weight: 'heavy', design: 'rounded' }), lineLimit(1), minimumScaleFactor(0.6)]}>{first.countdown}</Text>
            <Text modifiers={[font({ size: 12 }), lineLimit(1), opacity(0.85)]}>{`${first.title} · ${first.dateLabel}`}</Text>
          </VStack>
        ) : (
          <Text modifiers={[font({ size: 12 }), opacity(0.85)]}>記念日を追加しよう</Text>
        )}
      </VStack>
    );
  }

  // ── 着せ替えアイテム：写真の上に、窓のあいた立体の絵を重ね、看板に文字をのせる ──
  // 色つき・クリアのホーム画面（accented）では絵も文字も白く塗られて読めなくなるので、いつもの並びにする
  const art = env.widgetRenderingMode === 'accented' ? null : family === 'systemMedium' ? props.skin?.m : props.skin?.s;
  if (art) {
    const { photo: p, text: t, font: f, ink } = art;
    const round = p.r * 2 >= p.w - 0.5;
    const next = props.events[1];
    return (
      <ZStack modifiers={[containerBackground(bg, 'widget')]}>
        {props.photoUri ? (
          <Image
            uiImage={props.photoUri}
            modifiers={[resizable(), aspectRatio({ contentMode: 'fill' }), frame({ width: p.w, height: p.h }), clipShape(round ? 'circle' : 'roundedRectangle', p.r), rotationEffect(p.rot), offset({ x: p.x, y: p.y })]}
          />
        ) : (
          <Image systemName="heart.fill" size={p.h * 0.42} color={props.textColor} modifiers={[offset({ x: p.x, y: p.y })]} />
        )}
        <Image uiImage={art.uri} modifiers={[resizable(), frame({ width: art.w, height: art.h })]} />
        <VStack spacing={art.gap} modifiers={[frame({ width: t.w, height: t.h }), offset({ x: t.x, y: t.y })]}>
          <Text modifiers={[font({ size: f.name, weight: 'bold' }), foregroundStyle(ink.text), lineLimit(1), minimumScaleFactor(0.7)]}>{props.name}</Text>
          {first ? (
            <Text modifiers={[font({ size: f.count, weight: 'heavy', design: 'rounded' }), foregroundStyle(ink.count), lineLimit(1), minimumScaleFactor(0.5)]}>{first.countdown}</Text>
          ) : null}
          <Text modifiers={[font({ size: f.title, weight: 'semibold' }), foregroundStyle(ink.text), lineLimit(1), minimumScaleFactor(0.7)]}>
            {!first ? '記念日を追加しよう' : f.next ? `${first.title} · ${first.dateLabel}` : first.title}
          </Text>
          {f.next && next ? (
            <Text modifiers={[font({ size: f.next }), foregroundStyle(ink.text), opacity(0.85), lineLimit(1), minimumScaleFactor(0.7)]}>{`次：${next.title} ${next.countdown}`}</Text>
          ) : null}
        </VStack>
      </ZStack>
    );
  }

  const photo = props.photoUri ? (
    <Image
      uiImage={props.photoUri}
      modifiers={[resizable(), aspectRatio({ contentMode: 'fill' }), frame({ width: 46, height: 46 }), clipShape('circle')]}
    />
  ) : (
    <Image systemName="heart.fill" size={28} color={props.textColor} />
  );

  if (family === 'systemMedium') {
    const bigPhoto = props.photoUri ? (
      <Image
        uiImage={props.photoUri}
        modifiers={[resizable(), aspectRatio({ contentMode: 'fill' }), frame({ width: 120, height: 120 }), clipped(), clipShape('roundedRectangle', 18)]}
      />
    ) : (
      <ZStack modifiers={[frame({ width: 120, height: 120 })]}>
        <Image systemName="heart.fill" size={48} color={props.textColor} />
      </ZStack>
    );
    return (
      <HStack spacing={14} modifiers={[containerBackground(bg, 'widget')]}>
        {bigPhoto}
        <VStack alignment="leading" spacing={6}>
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(props.textColor), lineLimit(1)]}>{props.name}</Text>
          {first ? (
            <VStack alignment="leading" spacing={0}>
              <Text modifiers={[font({ size: 30, weight: 'heavy', design: 'rounded' }), foregroundStyle(props.textColor), minimumScaleFactor(0.6), lineLimit(1)]}>
                {first.countdown}
              </Text>
              <Text modifiers={[font({ size: 12 }), foregroundStyle(props.textColor), lineLimit(1)]}>
                {`${first.title} · ${first.dateLabel}`}
              </Text>
            </VStack>
          ) : (
            <Text modifiers={[font({ size: 12 }), foregroundStyle(props.textColor)]}>記念日を追加しよう</Text>
          )}
          {props.events[1] ? (
            <Text modifiers={[font({ size: 11 }), foregroundStyle(props.textColor), opacity(0.8), lineLimit(1)]}>
              {`次：${props.events[1].title} ${props.events[1].countdown}`}
            </Text>
          ) : null}
        </VStack>
        <Spacer />
      </HStack>
    );
  }

  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground(bg, 'widget')]}>
      <HStack spacing={8}>
        {photo}
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(props.textColor), lineLimit(2), minimumScaleFactor(0.7)]}>
          {props.name}
        </Text>
        <Spacer />
      </HStack>
      <Spacer />
      {first ? (
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[font({ size: 28, weight: 'heavy', design: 'rounded' }), foregroundStyle(props.textColor), minimumScaleFactor(0.5), lineLimit(1)]}>
            {first.countdown}
          </Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(props.textColor), lineLimit(1), padding({ top: 2 })]}>{first.title}</Text>
        </VStack>
      ) : (
        <Text modifiers={[font({ size: 12 }), foregroundStyle(props.textColor)]}>記念日を追加しよう</Text>
      )}
    </VStack>
  );
};

export default createWidget<OshiWidgetProps>('OshiWidget', OshiWidget, {
  empty: true,
  name: '',
  colors: ['#FF6FA5', '#C3A6F7'],
  textColor: '#FFFFFF',
  photoUri: '',
  events: [],
});
