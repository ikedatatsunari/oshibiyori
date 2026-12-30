import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { formatYMD, withMilestones } from './dates';
import { adoptLoginItems, assignLegacyOwned, claimPass, grantLogin, newGachaState } from './gacha/engine';
import { CHARA } from './chara';
import { recordLogin } from './login-bonus';
import { attachCharaPhoto, charaSeed } from './seed';
import { rescheduleNotifications } from './notifications';
import { removeOshi } from './oshi-ops';
import { rebaseFileUris } from './backup-uris';
import { deleteFileQuietly, livePhotoUri } from './photos';
import { convertStoredAvif } from './safe-image';
import type { Anniversary, AppData, LogEntry, Oshi } from './types';
import { swapChara as swapOut } from './starter';
import { syncWidget } from './widget-sync';

const KEY = 'oshi-app/data/v1';
/** 端末の写真の AVIF を JPEG にし終えた印（中身は枚数と日時） */
const AVIF_CHECKED_KEY = 'oshi-app/avif-checked/v1';
const EMPTY: AppData = { version: 1, oshis: [], anniversaries: [] };

/** 龍青の写真・切り抜きのうち、まだ無いものだけ埋める */
function fillChara(o: Oshi, p: Partial<Oshi>): Oshi {
  if (o.id !== CHARA.id) return o;
  return {
    ...o,
    photoUri: o.photoUri ?? p.photoUri,
    widgetPhotoUri: o.photoUri ? o.widgetPhotoUri : p.widgetPhotoUri,
    cutoutUri: o.cutoutUri ?? p.cutoutUri,
    widgetCutoutUri: o.cutoutUri ? o.widgetCutoutUri : p.widgetCutoutUri,
  };
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** 保存データを読めなかったとき。read: 2回とも読み出せなかった（この起動では保存しない） corrupt: 壊れていて読めなかった（別の名前で残して初めから） */
export type LoadProblem = 'read' | 'corrupt';

type Store = {
  ready: boolean;
  loadProblem: LoadProblem | null;
  data: AppData;
  /** 登録した記念日＋自動のキリ番 */
  all: Anniversary[];
  saveOshi: (o: Oshi) => void;
  deleteOshi: (id: string) => void;
  /** 龍青を消して、同じ場所にこの推しを入れる（lib/starter.ts） */
  swapChara: (o: Oshi) => void;
  saveAnniversary: (a: Anniversary) => void;
  deleteAnniversary: (id: string) => void;
  setWidgetOshi: (id: string | undefined) => void;
  saveLog: (l: LogEntry) => void;
  deleteLog: (id: string) => void;
  /**
   * その他の設定（ウィジェット着せ替え・マイホーム・予算など）をまとめて更新。
   * fn はその場で最新のデータに対して1回だけ呼ばれる（続けて呼んでも前の変更を消さない）
   */
  update: (fn: (d: AppData) => AppData) => void;
  /** 今のデータを端末に書き終えるまで待つ（課金の取引を終える前に使う）。書けなければ reject */
  saveNow: () => Promise<void>;
  addChara: () => void;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);
  const [resumed, setResumed] = useState(0);
  const [loadProblem, setLoadProblem] = useState<LoadProblem | null>(null);

  // 最新のデータ。変更はすべて commit で、このデータに対してその場で行う。
  // （setData の関数を使うと、画面の古い状態から計算した値で、直前の変更（購入のダイヤなど）を上書きすることがあるため）
  const dataRef = useRef(data);
  const commit = useCallback((fn: (d: AppData) => AppData) => {
    const next = fn(dataRef.current);
    if (next === dataRef.current) return;
    dataRef.current = next;
    setData(next);
  }, []);

  // 起動時・アプリに戻ってきたときにログイン日数を数える（1日1回）
  useEffect(() => {
    if (!ready) return;
    const check = () => {
      const now = new Date();
      const today = formatYMD(now);
      commit((d) => {
        const r = recordLogin(d.login, now);
        const gacha = adoptLoginItems(d.gacha ?? newGachaState(), d.login?.owned);
        if (r) return { ...d, login: r.state, gacha: grantLogin(gacha, today, r.bonus.dia, r.missed) };
        return gacha === d.gacha ? d : { ...d, gacha };
      });
      // 推し活パスの毎日分（アプリを開いた日に受け取る。ガチャ画面を開かなくてもよい）
      commit((d) => {
        const c = d.gacha ? claimPass(d.gacha, today) : null;
        return c ? { ...d, gacha: c } : d;
      });
    };
    check();
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      check();
      // 通知の許可ダイアログや設定アプリから戻ったときにも、通知を予約し直す
      setResumed((n) => n + 1);
    });
    return () => sub.remove();
  }, [ready, commit]);

  // 龍青の写真・切り抜きを作って、まだ無いところに付ける。使わなかった新しいファイルは消す
  const attachChara = useCallback(() => {
    attachCharaPhoto()
      .then((p) => {
        let kept: Oshi | undefined;
        commit((d) => {
          const oshis = d.oshis.map((o) => fillChara(o, p));
          kept = oshis.find((o) => o.id === CHARA.id);
          const ours = [p.photoUri, p.cutoutUri].filter((u): u is string => !!u && (u === kept?.photoUri || u === kept?.cutoutUri));
          return { ...d, oshis, ...(ours.length ? { charaFiles: [...(d.charaFiles ?? []), ...ours] } : {}) };
        });
        const used = [kept?.photoUri, kept?.widgetPhotoUri, kept?.cutoutUri, kept?.widgetCutoutUri];
        for (const u of [p.photoUri, p.widgetPhotoUri, p.cutoutUri, p.widgetCutoutUri]) if (u && !used.includes(u)) deleteFileQuietly(u);
      })
      .catch(() => {});
  }, [commit]);

  useEffect(() => {
    const load = async () => {
      // 以前の版で端末に入った AVIF の写真を、画面に出す前に JPEG にする（古い libavif に渡さないため。1回だけ）
      if (!(await AsyncStorage.getItem(AVIF_CHECKED_KEY).catch(() => null))) {
        const r = await convertStoredAvif().catch(() => null);
        if (r) await AsyncStorage.setItem(AVIF_CHECKED_KEY, JSON.stringify({ ...r, at: new Date().toISOString() })).catch(() => {});
      }
      // 読み出しに失敗したときは一度だけ読み直し、それでもだめならこの起動では保存しない
      // （端末に残っているデータを空のデータで上書きしないため。購入は保存できるまで取引を終えないので失われない）
      const raw = await AsyncStorage.getItem(KEY).catch(() => AsyncStorage.getItem(KEY));
      let parsed: AppData | null = null;
      if (raw) {
        try {
          // iOS はアップデートや復元でアプリのフォルダ名が変わることがある。保存した写真のパスを今のフォルダに合わせる
          parsed = { ...EMPTY, ...JSON.parse(rebaseFileUris(raw, livePhotoUri)) };
        } catch {
          // 壊れて読めないデータは、上書きする前に別の名前で残しておく（残せなければ下の catch で「読めなかった」扱い）
          await AsyncStorage.setItem(`${KEY}/unreadable-${Date.now()}`, raw);
          setLoadProblem('corrupt');
        }
      }
      if (parsed) {
        // 以前の版で消した推しを指したままのホームの推しは外す
        if (parsed.homeOshiId && !parsed.oshis.some((o) => o.id === parsed.homeOshiId)) parsed.homeOshiId = undefined;
        // ガチャの数（天井の回数など）が欠けたり壊れたりしていても動くように整える。
        // 推しごとに分ける前の景品は、いまのホームの推しのものにする
        if (parsed.gacha != null) parsed.gacha = assignLegacyOwned(parsed.gacha, parsed.homeOshiId ?? parsed.oshis[0]?.id ?? CHARA.id);
        const data = parsed;
        commit(() => data);
        // 以前の版で入れた龍青に、切り抜き画像を足す
        const chara = data.oshis.find((o) => o.id === CHARA.id);
        if (chara && !chara.cutoutUri) attachChara();
      } else {
        // 初回起動：公式キャラの龍青を最初の推しとして入れておく（あとから編集・削除できる）
        commit(() => ({ ...EMPTY, ...charaSeed(new Date()) }));
        attachChara();
      }
      loaded.current = true;
    };
    load()
      .catch(() => setLoadProblem('read'))
      .finally(() => setReady(true));
  }, [commit, attachChara]);

  // 変更のたびに保存する
  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
  }, [data]);

  // 通知とウィジェットは、使うデータが変わったとき・ログインした日が変わったとき・アプリに戻ったときだけ作り直す
  // （ガチャを引くたびに通知の予約を全部やり直すと重いため）
  const loginDay = data.login?.last;
  useEffect(() => {
    if (!loaded.current) return;
    const d = dataRef.current;
    rescheduleNotifications(d).catch(() => {});
    // ウィジェット未対応環境（Expo Go 等）では何もしない
    syncWidget(d).catch(() => {});
  }, [data.oshis, data.anniversaries, data.countFromZero, data.notify, data.todos, data.lives, data.widgetOshiId, data.widgetStyle, data.widgetItem, loginDay, resumed]);

  const saveOshi = useCallback((o: Oshi) => {
    commit((d) => {
      const exists = d.oshis.some((x) => x.id === o.id);
      return { ...d, oshis: exists ? d.oshis.map((x) => (x.id === o.id ? o : x)) : [...d.oshis, o] };
    });
  }, [commit]);

  const deleteOshi = useCallback((id: string) => {
    let files: string[] = [];
    commit((d) => {
      const r = removeOshi(d, id);
      files = r.files;
      return r.data;
    });
    files.forEach(deleteFileQuietly);
  }, [commit]);

  const swapChara = useCallback((o: Oshi) => {
    let files: string[] = [];
    commit((d) => {
      const r = swapOut(d, o, CHARA.id);
      files = r.files;
      return r.data;
    });
    // 入れ替えたデータを書き終えてから、前の写真を消す（書く前に終わっても、龍青が写真なしで残らないように）
    AsyncStorage.setItem(KEY, JSON.stringify(dataRef.current))
      .then(() => files.forEach(deleteFileQuietly))
      .catch(() => {});
  }, [commit]);

  const saveAnniversary = useCallback((a: Anniversary) => {
    commit((d) => {
      const prev = d.anniversaries.find((x) => x.id === a.id);
      // 追加・日付やくり返しの変更をした日を残す（記念日ガチャは7日間開かない）
      const changed = !prev || prev.date !== a.date || prev.repeatYearly !== a.repeatYearly;
      const saved: Anniversary = { ...a, dateSetAt: changed ? formatYMD(new Date()) : prev.dateSetAt };
      return {
        ...d,
        anniversaries: prev ? d.anniversaries.map((x) => (x.id === a.id ? saved : x)) : [...d.anniversaries, saved],
      };
    });
  }, [commit]);

  const deleteAnniversary = useCallback((id: string) => {
    commit((d) => ({ ...d, anniversaries: d.anniversaries.filter((a) => a.id !== id) }));
  }, [commit]);

  const setWidgetOshi = useCallback((id: string | undefined) => {
    commit((d) => ({ ...d, widgetOshiId: id }));
  }, [commit]);

  const saveLog = useCallback((l: LogEntry) => {
    commit((d) => {
      const logs = d.logs ?? [];
      const exists = logs.some((x) => x.id === l.id);
      return { ...d, logs: exists ? logs.map((x) => (x.id === l.id ? l : x)) : [l, ...logs] };
    });
  }, [commit]);

  const deleteLog = useCallback((id: string) => {
    commit((d) => {
      const target = d.logs?.find((x) => x.id === id);
      deleteFileQuietly(target?.photoUri);
      return { ...d, logs: (d.logs ?? []).filter((x) => x.id !== id) };
    });
  }, [commit]);

  const update = commit;
  const saveNow = useCallback(async () => {
    if (!loaded.current) throw new Error('not loaded');
    await AsyncStorage.setItem(KEY, JSON.stringify(dataRef.current));
  }, []);

  /** 龍青をあとから推しに追加する（すでにいれば何もしない） */
  const addChara = useCallback(() => {
    const seed = charaSeed(new Date());
    commit((d) => (d.oshis.some((o) => o.id === CHARA.id) ? d : { ...d, oshis: [...d.oshis, ...seed.oshis], anniversaries: [...d.anniversaries, ...seed.anniversaries] }));
    attachChara();
  }, [commit, attachChara]);

  const all = useMemo(() => withMilestones(data.anniversaries, !!data.countFromZero), [data.anniversaries, data.countFromZero]);
  const value = useMemo(
    () => ({ ready, loadProblem, data, all, saveOshi, deleteOshi, swapChara, saveAnniversary, deleteAnniversary, setWidgetOshi, saveLog, deleteLog, update, saveNow, addChara }),
    [ready, loadProblem, data, all, saveOshi, deleteOshi, swapChara, saveAnniversary, deleteAnniversary, setWidgetOshi, saveLog, deleteLog, update, saveNow, addChara],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error('StoreProvider missing');
  return v;
}

export function useOshi(id: string | undefined): Oshi | undefined {
  const { data } = useStore();
  return data.oshis.find((o) => o.id === id);
}
