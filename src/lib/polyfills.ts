// React Native には Node の process.emitWarning がない。three の CommonJS 版は読み込み時にこれを呼ぶため、
// ないと 3D の部屋を開いた瞬間に "undefined is not a function" で落ちる（1.0.0/1.1.0 の起動時クラッシュの原因）
const g = globalThis as { process?: { emitWarning?: unknown } };
g.process ??= {};
if (typeof g.process.emitWarning !== 'function') {
  g.process.emitWarning = () => {};
}
