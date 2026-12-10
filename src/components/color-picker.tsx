import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { isHex, MAX_COLORS, PRESET_COLORS } from '@/lib/colors';
import { T } from '@/lib/theme';

import { s } from './ui';

export function ColorPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [hex, setHex] = useState('#');

  const toggle = (c: string) => {
    const has = value.some((v) => v.toLowerCase() === c.toLowerCase());
    if (has) onChange(value.filter((v) => v.toLowerCase() !== c.toLowerCase()));
    else if (value.length < MAX_COLORS) onChange([...value, c]);
  };

  return (
    <View style={{ gap: 10 }}>
      <Text style={s.label}>
        推しカラー（{value.length}/{MAX_COLORS}色・タップした順に使います）
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {PRESET_COLORS.map((c) => {
          const idx = value.findIndex((v) => v.toLowerCase() === c.hex.toLowerCase());
          return (
            <Pressable key={c.hex} onPress={() => toggle(c.hex)} accessibilityRole="button" accessibilityLabel={c.name} accessibilityState={{ selected: idx >= 0 }} style={{ alignItems: 'center', width: 52 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: c.hex,
                  borderWidth: idx >= 0 ? 3 : 1,
                  borderColor: idx >= 0 ? T.text : '#0002',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                {idx >= 0 ? <Text style={{ fontWeight: '800', color: '#fff', textShadowColor: '#000a', textShadowRadius: 3 }}>{idx + 1}</Text> : null}
              </View>
              <Text style={{ fontSize: 10, color: T.sub, marginTop: 2 }}>{c.name}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput
          value={hex}
          onChangeText={(t) => setHex(t.startsWith('#') ? t : '#' + t)}
          autoCapitalize="none"
          maxLength={7}
          placeholder="#FF6FA5"
          style={[s.input, { flex: 1 }]}
        />
        <Pressable
          disabled={!isHex(hex) || value.length >= MAX_COLORS}
          onPress={() => {
            toggle(hex.toUpperCase());
            setHex('#');
          }}
          style={{ opacity: !isHex(hex) || value.length >= MAX_COLORS ? 0.4 : 1, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, backgroundColor: T.accentSoft }}>
          <Text style={{ color: T.accent, fontWeight: '700' }}>カラーコードで追加</Text>
        </Pressable>
      </View>
      {value.length > 0 ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {value.map((c) => (
            <Pressable key={c} onPress={() => toggle(c)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, ...chip }}>
              <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c }} />
              <Text style={{ fontSize: 12, color: T.text }}>{c} ✕</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const chip = { borderRadius: 999, borderWidth: 1, borderColor: T.line, backgroundColor: T.card, paddingHorizontal: 10, paddingVertical: 6 };
