import { HStack, Image, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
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
  opacity,
  padding,
  resizable,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

export type OshiWidgetEvent = { title: string; countdown: string; dateLabel: string };

export type OshiWidgetProps = {
  empty: boolean;
  name: string;
  colors: string[];
  textColor: string;
  photoUri: string;
  events: OshiWidgetEvent[];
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
  const photo = props.photoUri ? (
    <Image
      uiImage={props.photoUri}
      modifiers={[resizable(), aspectRatio({ contentMode: 'fill' }), frame({ width: 46, height: 46 }), clipShape('circle')]}
    />
  ) : (
    <Image systemName="heart.fill" size={28} color={props.textColor} />
  );

  if (env.widgetFamily === 'systemMedium') {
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
