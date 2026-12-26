import { Alert } from 'react-native';

import { removeGoods } from './goods';
import { deleteFileQuietly } from './photos';
import type { useStore } from './store';
import type { GoodsItem } from './types';

/** 確かめてから、グッズと写真のファイルを消す。グッズを消すときは必ずここを通す */
export function confirmDeleteGoods(g: GoodsItem, update: ReturnType<typeof useStore>['update'], onDeleted?: () => void) {
  Alert.alert(`「${g.name}」を削除しますか？`, '写真も消えて、元に戻せません。ボードや痛バ、マイホームに飾った分と、求・譲画像の「譲」に入れた分もなくなります。', [
    { text: 'やめる', style: 'cancel' },
    {
      text: '削除',
      style: 'destructive',
      onPress: () => {
        // 編集画面で写真を差し替えていても、いまの写真のファイルを消す
        let file: string | undefined;
        update((d) => {
          file = d.goods?.find((x) => x.id === g.id)?.imageUri;
          return removeGoods(d, g.id);
        });
        deleteFileQuietly(file);
        onDeleted?.();
      },
    },
  ]);
}
