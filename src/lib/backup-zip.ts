// バックアップの zip を、写真1枚ずつ読み書きする（全部を一度にメモリに載せない）。
// 推し20人・グッズ50個の写真が入ると100MBを超えることがあり、まとめて読み書きすると
// 元のデータ・zip・書き出し用のコピーで2〜3倍のメモリを使ってしまうため。
// 画面やファイルの仕組みを読み込まないので、テストからそのまま使える。
import { Unzip, UnzipInflate, Zip, ZipPassThrough } from 'fflate';

/**
 * 入れるものを1つずつ受け取り、zip を少しずつ write に渡す（圧縮なし。写真はすでに縮めてあるため）。
 * write は受け取った順にファイルへ書く。
 */
export async function writeZip(entries: AsyncIterable<{ name: string; bytes: Uint8Array }>, write: (chunk: Uint8Array) => void): Promise<void> {
  let failed: Error | null = null;
  const zip = new Zip((err, chunk) => {
    if (err) failed = err;
    else write(chunk);
  });
  for await (const { name, bytes } of entries) {
    if (failed) break;
    const e = new ZipPassThrough(name);
    zip.add(e);
    e.push(bytes, true);
  }
  zip.end();
  if (failed) throw failed;
}

/**
 * zip を read で少しずつ読み、ファイルが1つ読み終わるたびに onEntry に渡す。
 * keep が false のファイルは中身を貯めずに読み飛ばす（データだけ見たいとき）。
 * read は読み終わると空の配列を返す。
 */
export async function readZip(
  read: (length: number) => Uint8Array,
  onEntry: (name: string, bytes: Uint8Array) => void | Promise<void>,
  keep: (name: string) => boolean = () => true,
  chunkSize = 256 * 1024,
): Promise<void> {
  const done: { name: string; bytes: Uint8Array }[] = [];
  let failed: Error | null = null;
  const unzip = new Unzip((file) => {
    if (!keep(file.name)) {
      file.ondata = () => {};
      file.start();
      return;
    }
    const parts: Uint8Array[] = [];
    let size = 0;
    file.ondata = (err, data, final) => {
      if (err) {
        failed = err;
        return;
      }
      if (data.length) {
        parts.push(data);
        size += data.length;
      }
      if (final) {
        const out = new Uint8Array(size);
        let at = 0;
        for (const p of parts) {
          out.set(p, at);
          at += p.length;
        }
        done.push({ name: file.name, bytes: out });
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for (;;) {
    const chunk = read(chunkSize);
    const last = chunk.length < chunkSize;
    unzip.push(chunk, last);
    if (failed) throw failed;
    while (done.length) {
      const e = done.shift()!;
      await onEntry(e.name, e.bytes);
    }
    if (last) break;
  }
}
