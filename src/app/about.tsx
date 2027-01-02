import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { Card, s } from '@/components/ui';
import { T } from '@/lib/theme';

const TERMS: { h: string; p: string }[] = [
  { h: '1. このアプリについて', p: '推し日和（以下「本アプリ」）は、推しの記念日や推し活の記録を管理し、画像を作るためのアプリです。本規約に同意のうえご利用ください。' },
  { h: '2. データの保存', p: '登録した推し・記念日・写真などのデータは、お使いの端末の中にだけ保存されます。端末の故障やアプリの削除に備えて、設定の「バックアップを作る」で定期的に保存してください。データの消失について、開発者は責任を負いかねます。' },
  { h: '3. 写真・画像の取り扱い', p: '本アプリに取り込む写真や、作った画像を投稿するときは、肖像権・著作権などの権利を侵害しないようご注意ください。公式の規約で二次利用が禁止されている画像は使わないでください。' },
  { h: '4. 禁止事項', p: '法令や公序良俗に反する利用、他人の権利を侵害する利用、本アプリの解析・改変・再配布を禁止します。' },
  { h: '5. 推しカードガチャ・ダイヤ', p: 'ガチャはダイヤ・チケット・毎日の無料1回で引けます。各アイテムの提供割合はガチャ画面の「提供割合」に表示しています。ダイヤには、購入した有償ダイヤと、ログインボーナスや動画などで配られる無償ダイヤがあり、無償分から先に使われます。購入したダイヤは、法令に定める場合を除き払い戻しできません。ダイヤやガチャの記録は端末の中に保存されるため、バックアップがないままアプリの削除や端末の故障・紛失で失われた場合は復元できません。バックアップからの復元は、機種変更など1台の端末でお使いいただくことを前提としています。同じバックアップを複数の端末に復元して、ダイヤを重ねて使うことはご遠慮ください。未成年の方は保護者の同意を得てから購入してください（16歳未満は1か月5,000円、16〜17歳は1か月10,000円まで）。' },
  { h: '6. 推し日和 Plus（定期購読）', p: '推し日和 Plus は、登録できる推しとグッズの数を増やす、月額の自動更新の定期購読です。推し5人まで・10人まで・20人までの3つのプランがあり、グッズはどのプランでも50個まで登録できます（無料では推し2人・グッズ10個まで）。料金は購入画面に表示します。お支払いは Apple アカウントに請求され、期間が終わる24時間前までに解約しない限り1か月ごとに自動で更新されます。プランを上げるとすぐに切り替わり、下げると今の期間が終わってから切り替わります。解約は設定アプリ → Apple アカウント → サブスクリプションからいつでもでき、解約しても期間の終わりまでは使えます。無料体験がある場合、無料期間中に解約すれば料金はかかりません。購読が終わる・プランを下げるなどで上限を超えても、それまでに登録した推し・グッズ・記録は消えません（上限を下回るまで、新しく追加できなくなるだけです）。返金は Apple の定めに従います。' },
  { h: '7. 広告', p: '「動画を見てダイヤをもらう」では、Google AdMob の動画広告を表示します。広告の内容は広告主の責任によるもので、広告から移動した先のサービスについて開発者は責任を負いません。' },
  { h: '8. 内容の変更・提供の終了', p: '本アプリの内容は予告なく変更・終了することがあります。有償ダイヤが残っている状態で提供を終了する場合は、法令に従って払い戻しを行います。' },
  { h: '9. 免責', p: '本アプリの利用によって生じた損害について、開発者の故意または重大な過失による場合を除き、責任を負いません。通知は端末の設定や状態によって届かないことがあります。' },
  { h: '10. お問い合わせ', p: '設定の「お問い合わせ・よくある質問」からご連絡ください。' },
];

const LICENSES: { name: string; license: string; by: string }[] = [
  { name: 'Fluent Emoji（3Dアイテムの画像）', license: 'MIT License', by: 'Microsoft Corporation' },
  { name: 'Zen Maru Gothic / M PLUS Rounded 1c / Dela Gothic One / Reggae One / RocknRoll One / Yusei Magic / Hachi Maru Pop / DotGothic16 / Mochiy Pop One / Rampart One / Yomogi / Kiwi Maru / Stick / Zen Antique / Potta One / Kaisei Decol / New Tegomin / Yuji Boku / WDXL Lubrifont JP N / Hina Mincho', license: 'SIL Open Font License 1.1', by: '各フォントの作者（Google Fonts）' },
  { name: 'React / React Native', license: 'MIT License', by: 'Meta Platforms, Inc.' },
  { name: 'Expo（expo-keep-awake など、expo- で始まる公式の部品を含む）', license: 'MIT License', by: '650 Industries, Inc.' },
  { name: 'three.js', license: 'MIT License', by: 'three.js authors' },
  { name: 'react-three-fiber', license: 'MIT License', by: 'Poimandres' },
  { name: 'react-native-gesture-handler / react-native-reanimated / react-native-screens / react-native-worklets', license: 'MIT License', by: 'Software Mansion' },
  { name: 'react-native-safe-area-context', license: 'MIT License', by: 'Janic Duplessis' },
  { name: '@react-native-async-storage/async-storage', license: 'MIT License', by: 'React Native Community' },
  { name: '@react-native-community/datetimepicker', license: 'MIT License', by: 'React Native Community' },
  { name: 'react-native-view-shot', license: 'MIT License', by: 'Gaëtan Renaudeau' },
  { name: 'fflate', license: 'MIT License', by: 'Arjun Barrett' },
  { name: 'expo-iap', license: 'MIT License', by: 'hyochan' },
  { name: 'react-native-google-mobile-ads', license: 'Apache License 2.0', by: 'Invertase Limited' },
  { name: 'Google Mobile Ads SDK', license: 'Google Mobile Ads SDK の利用規約', by: 'Google LLC' },
  { name: 'SDWebImage / SDWebImageWebPCoder / SDWebImageAVIFCoder / SDWebImageSVGCoder（画像の読み込み。expo-image の中で使用）', license: 'MIT License', by: 'Olivier Poitrey ほか SDWebImage の作者' },
  { name: 'libwebp（WebP 画像の読み書き）', license: 'BSD 3-Clause License', by: 'Google Inc.' },
  { name: 'libavif（AVIF 画像の読み込み）', license: 'BSD 2-Clause License', by: 'Joe Drago ほか libavif の作者' },
];

const MIT =
  'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.';

const BSD =
  'Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met: 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer. 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution. 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission. THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.';

const APACHE =
  'Licensed under the Apache License, Version 2.0. You may obtain a copy of the License at https://www.apache.org/licenses/LICENSE-2.0 . Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.';

export default function About() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const terms = doc !== 'licenses';
  return (
    <ScrollView style={s.screen} contentContainerStyle={[s.content, { paddingBottom: 60 }]}>
      <Stack.Screen options={{ title: terms ? '利用規約' : 'ライセンス' }} />
      {terms ? (
        <>
          {TERMS.map((t) => (
            <View key={t.h} style={{ gap: 4 }}>
              <Text style={{ color: T.text, fontWeight: '800' }}>{t.h}</Text>
              <Text style={{ color: T.text, lineHeight: 22 }}>{t.p}</Text>
            </View>
          ))}
          <Text style={s.sub}>2026年12月 制定・2026年12月 改定（ガチャ・ダイヤ・広告・推し日和 Plus を追加）</Text>
        </>
      ) : (
        <>
          <Text style={s.sub}>本アプリは、次のオープンソースソフトウェア・素材を利用しています。</Text>
          {LICENSES.map((l) => (
            <Card key={l.name} style={{ gap: 2 }}>
              <Text style={{ color: T.text, fontWeight: '700' }}>{l.name}</Text>
              <Text style={s.sub}>
                {l.license}・{l.by}
              </Text>
            </Card>
          ))}
          <Text style={{ color: T.text, fontWeight: '800' }}>Apple の商標</Text>
          <Text style={[s.sub, { fontSize: 11, lineHeight: 16 }]}>Apple, Apple Music, and iTunes Store are trademarks of Apple Inc., registered in the U.S. and other countries.</Text>
          <Text style={{ color: T.text, fontWeight: '800' }}>MIT License</Text>
          <Text style={[s.sub, { fontSize: 11, lineHeight: 16 }]}>{MIT}</Text>
          <Text style={{ color: T.text, fontWeight: '800' }}>Apache License 2.0</Text>
          <Text style={[s.sub, { fontSize: 11, lineHeight: 16 }]}>{APACHE}</Text>
          <Text style={{ color: T.text, fontWeight: '800' }}>BSD License（libwebp: 3条項、libavif: 1と2の2条項）</Text>
          <Text style={[s.sub, { fontSize: 11, lineHeight: 16 }]}>Copyright (c) 2010, Google Inc. / Copyright 2019 Joe Drago. All rights reserved. {BSD}</Text>
          <Text style={{ color: T.text, fontWeight: '800' }}>SIL Open Font License 1.1</Text>
          <Text style={[s.sub, { fontSize: 11, lineHeight: 16 }]}>フォントは SIL Open Font License 1.1 に基づいて同梱しています。フォント単体での販売はできません。全文: https://openfontlicense.org</Text>
        </>
      )}
    </ScrollView>
  );
}
