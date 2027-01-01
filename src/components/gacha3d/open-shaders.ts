// 3Dの開封演出の、光と紙ふぶきの描き方（シェーダー）。動きは時刻から計算するので、何百個あっても毎コマの準備は時刻を渡すだけ。
// 色はすべて画面に出る色（sRGB）のまま扱う。画像は使わない

/** どの描き方にも共通で渡す値と、よく使う計算 */
export const COMMON = /* glsl */ `
uniform float uT, uFlow, uSince, uCharge, uHouse, uSpread, uRain, uTier, uRest;
uniform vec3 uCol, uPrev, uOshi;
/* 2乗。pow は負の数を渡すと、機種によって真っ白になる */
float sq(float x) { return x * x; }
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
/* URの虹。にごる緑や茶を通らないよう、桃・藤・空・シャンパンの4色を回す */
vec3 aurora(float h) {
  float k = fract(h) * 4.0;
  vec3 a = vec3(1.0, 0.52, 0.76), b = vec3(0.68, 0.56, 1.0), c = vec3(0.45, 0.80, 1.0), d = vec3(1.0, 0.86, 0.60);
  float f = smoothstep(0.0, 1.0, fract(k));
  return k < 1.0 ? mix(a, b, f) : k < 2.0 ? mix(b, c, f) : k < 3.0 ? mix(c, d, f) : mix(d, a, f);
}
vec3 glowAt(float h) { return mix(uCol, aurora(h), uRain); }
/* 金属に映りこむ会場。上に大きな照明、左右に縦長の照明、水平線より下は暗い床 */
vec3 studio(vec3 r, vec3 metal) {
  float up = smoothstep(-0.12, 0.10, r.y + 0.06 * sin(r.x * 5.0));
  float sky = mix(0.10, 0.46, up) + 0.26 * smoothstep(0.1, 0.9, r.y);
  float box1 = smoothstep(0.50, 0.58, r.y) * smoothstep(0.90, 0.80, r.y) * smoothstep(0.75, 0.6, abs(r.x));
  float side = smoothstep(0.62, 0.70, abs(r.x)) * smoothstep(0.90, 0.82, abs(r.x)) * smoothstep(-0.5, -0.2, r.y);
  float low = smoothstep(-0.30, -0.24, r.y) * smoothstep(-0.14, -0.20, r.y) * 0.5;
  return metal * (sky + 0.5 * side + low) + mix(metal, vec3(1.0), 0.72) * (box1 * 0.95 + side * 0.25);
}
`;

export const DOME = {
  v: /* glsl */ `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  f: /* glsl */ `
varying vec3 vP;
void main() {
  vec3 d = normalize(vP);
  float up = d.y;
  vec3 c = mix(vec3(0.028, 0.026, 0.085), vec3(0.008, 0.010, 0.032), smoothstep(-0.05, 0.6, up));
  float lift = uHouse * (0.35 + 0.65 * smoothstep(-0.2, 0.5, uSince));
  /* 舞台の後ろから立ちのぼる光のもや */
  float back = exp(-sq(length(vec2(d.x * 0.9, up - 0.02)) * 2.3)) * smoothstep(0.0, -0.6, d.z);
  c += glowAt(d.x * 0.7 + 0.1) * back * 0.22 * lift;
  c += uOshi * exp(-sq((up - 0.05) * 5.0)) * 0.10 * lift;
  /* 色の段が見えないように、ごく小さいざらつきを足す */
  c += (hash2(gl_FragCoord.xy) - 0.5) / 160.0;
  gl_FragColor = vec4(c, 1.0);
}`,
};

/** 客席のペンライト */
export const LIGHTS = {
  v: /* glsl */ `
attribute vec3 aPos; attribute vec3 aSeed;
varying vec2 vUv; varying vec3 vC; varying float vA;
void main() {
  vUv = position.xy;
  float on = smoothstep(aSeed.x * 0.45, aSeed.x * 0.45 + 0.16, uT);
  float far = length(aPos.xz) / 17.0;
  /* 舞台から客席の奥へ、新しい色が波のように広がる */
  float wave = smoothstep(0.0, 0.16, uSpread * 1.2 - far);
  vec3 now = mix(uCol, aurora(aSeed.y), uRain);
  vec3 c = mix(uPrev, now, wave);
  float crest = exp(-sq((uSpread * 1.2 - far - 0.08) * 9.0)) * step(uSpread, 0.999);
  vec3 p = aPos;
  float beat = uT * 4.4 + aPos.x * 0.12;
  float cheer = smoothstep(0.0, 0.25, uSince) * exp(-max(uSince, 0.0) * 0.8);
  float sway = sin(beat + aSeed.z * 0.8) * (0.22 + 0.25 * cheer) + (aSeed.y - 0.5) * 0.3;
  p.y += 0.05 * sin(beat * 2.0 + aSeed.z * 3.0) + cheer * 0.16 * abs(sin(uT * 7.0 + aSeed.z * 2.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float near = smoothstep(2.6, 5.5, -mv.z);
  vec2 q = position.xy * vec2(0.34, 0.62) * (0.85 + aSeed.z * 0.35);
  q = mat2(cos(sway), -sin(sway), sin(sway), cos(sway)) * (q + vec2(0.0, 0.16));
  mv.xy += q;
  vC = c * (1.0 + crest * 1.2);
  vA = on * near * mix(0.03, 1.0, uHouse) * (0.55 + 0.45 * aSeed.x) * mix(1.0, 0.72, smoothstep(6.0, 18.0, -mv.z)) * (1.0 - 0.45 * uRest);
  gl_Position = projectionMatrix * mv;
}`,
  f: /* glsl */ `
varying vec2 vUv; varying vec3 vC; varying float vA;
void main() {
  /* 細長い芯と、そのまわりのにじみ */
  vec2 p = vUv * vec2(0.34, 0.62);
  float d = length(vec2(p.x, max(abs(p.y) - 0.11, 0.0)));
  float core = smoothstep(0.021, 0.010, d);
  float halo = pow(max(0.0, 1.0 - d / 0.165), 2.6);
  vec3 c = vC * halo * 0.62 + mix(vC, vec3(1.0), 0.72) * core;
  gl_FragColor = vec4(c * vA, 1.0);
}`,
};

/** 舞台の床（黒い鏡のような円い台） */
export const FLOOR = {
  v: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  f: /* glsl */ `
varying vec2 vP;
float ln(float d, float w) { float a = fwidth(d) + 1e-4; return smoothstep(w + a, w - a * 0.5, abs(d)); }
void main() {
  float r = length(vP) / 2.05, a = atan(vP.y, vP.x);
  vec3 g = glowAt(a / 6.2831 + uT * 0.05);
  vec3 c = vec3(0.016, 0.017, 0.045);
  float lit = 0.35 + 0.65 * uCharge;
  float rays = pow(0.5 + 0.5 * cos(a * 24.0), 24.0) * smoothstep(0.25, 0.5, r) * smoothstep(0.98, 0.6, r);
  float rings = ln(r - 0.34, 0.006) + ln(r - 0.66, 0.004) + ln(r - 0.70, 0.010) + ln(r - 0.95, 0.012);
  /* ためた力が、床の線を内から外へ走る */
  float run = exp(-sq((r - fract(uT * 0.85) * 1.3) * 7.0)) * step(uSince, 0.0) * uCharge;
  c += g * (rays * 0.22 + rings * 0.75) * lit * (0.6 + 1.6 * run);
  /* 上に浮かぶカードの光の映りこみ */
  c += g * exp(-r * r * 7.0) * (0.25 + 0.75 * uCharge) * 0.55;
  c += vec3(1.0) * exp(-r * r * 60.0) * 0.2 * uCharge;
  float hit = exp(-sq((r - uSince * 1.6) * 5.0)) * step(0.0, uSince) * exp(-max(uSince, 0.0) * 2.0);
  c += mix(g, vec3(1.0), 0.2) * hit * 0.7;
  gl_FragColor = vec4(c * mix(0.12, 1.0, uHouse), 1.0);
}`,
};

/** 台のふちと、カードの後ろの大きな輪に走る光。uv.x が一周 */
export const LED = {
  v: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  f: /* glsl */ `
varying vec2 vUv; uniform float uGauge;
void main() {
  /* 下から両側へ、ためた力のぶんだけ灯っていく（満ちたらはじける） */
  float a = abs(fract(vUv.x + 0.25) - 0.5) * 2.0;
  float full = uGauge > 0.5 ? (uSince > 0.0 ? 1.0 : smoothstep(a - 0.015, a + 0.015, 1.04 * uCharge)) : 1.0;
  float tip = uGauge * exp(-sq((a - 1.04 * uCharge) * 16.0)) * step(uSince, 0.0);
  float run = 0.72 + 0.28 * sin(vUv.x * 6.2831 * 12.0 - uT * 5.0);
  vec3 g = glowAt(vUv.x * 2.0 + uT * 0.12);
  vec3 c = mix(g * 0.10, mix(g, vec3(1.0), 0.45) * run, full) + vec3(1.0) * tip;
  gl_FragColor = vec4(c * mix(0.08, 1.0, uGauge > 0.5 ? max(uHouse, 0.35) : uHouse), 1.0);
}`,
};

/** 輪のまわりのにじむ光（板1枚） */
export const RING_GLOW = {
  v: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  f: /* glsl */ `
varying vec2 vP; uniform float uR;
void main() {
  float r = length(vP), a = abs(fract(atan(vP.y, vP.x) / 6.2831 + 0.25) - 0.5) * 2.0;
  float full = uSince > 0.0 ? 1.0 : smoothstep(a - 0.04, a + 0.04, 1.04 * uCharge);
  float d = abs(r - uR);
  float g = exp(-d * 9.0) * 0.55 + exp(-d * 2.6) * 0.20;
  vec3 c = glowAt(atan(vP.y, vP.x) / 3.1416 + uT * 0.12) * g * full;
  gl_FragColor = vec4(c * max(uHouse, 0.3) * smoothstep(uR * 2.0, uR * 1.5, r), 1.0);
}`,
};

/** 天井と床から差す光の柱。aBase=光源、aAim=ふだん向く先、aSeed.x=何番目に点くか */
export const BEAMS = {
  v: /* glsl */ `
attribute vec3 aBase; attribute vec3 aAim; attribute vec3 aSeed; uniform vec3 uHit;
varying float vY; varying vec3 vN; varying vec3 vV; varying float vA; varying float vH;
void main() {
  float on = max(smoothstep(aSeed.x, aSeed.x + 0.12, uTier / 3.0 + 0.02) * smoothstep(0.0, 0.5, uCharge), smoothstep(0.02, 0.2, uSince) * step(aSeed.x, uTier / 3.0 + 0.34));
  vec3 aim = aAim + vec3(sin(uT * 0.9 + aSeed.y * 6.28) * 2.6, 0.0, cos(uT * 0.7 + aSeed.y * 9.0) * 1.2);
  float lock = smoothstep(0.55, 1.0, uCharge) * (1.0 - smoothstep(0.0, 1.0, uSince) * 0.85);
  vec3 dir = normalize(mix(aim, uHit, lock) - aBase);
  vec3 sx = normalize(cross(dir, vec3(0.0, 0.0, 1.0))), sy = cross(dir, sx);
  float len = 12.0;
  vY = uv.y;
  float w = mix(0.05, 0.95, vY) * (0.8 + 0.4 * aSeed.z);
  vec3 n = sx * position.x + sy * position.z;
  vec4 mv = modelViewMatrix * vec4(aBase + dir * vY * len + n * w, 1.0);
  vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz);
  vA = on * (0.55 + 0.45 * aSeed.z) * uHouse * mix(1.0, 0.55, smoothstep(0.1, 0.9, uSince)); vH = aSeed.y;
  gl_Position = projectionMatrix * mv;
}`,
  f: /* glsl */ `
varying float vY; varying vec3 vN; varying vec3 vV; varying float vA; varying float vH;
void main() {
  float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.4);
  float fall = pow(1.0 - vY, 1.7) + 0.05 * (1.0 - vY);
  float dust = 0.8 + 0.2 * vnoise(vY * 14.0 - uT * 0.8 + vH * 30.0);
  gl_FragColor = vec4(mix(glowAt(vH), vec3(1.0), 0.18) * edge * fall * dust * vA * 0.34, 1.0);
}`,
};

/** カードの後ろに開く放射状の光 */
export const HALO = {
  v: /* glsl */ `varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  f: /* glsl */ `
varying vec2 vP; uniform float uPower;
void main() {
  float r = length(vP), a = atan(vP.y, vP.x) / 6.2831 + 0.5;
  float open = smoothstep(0.0, 0.55, uSince);
  float n = 0.0;
  /* 太い筋と細い筋を、逆向きにゆっくり回して重ねる。一周の継ぎ目が出ないよう、角度は円周上で取る */
  vec2 e = vec2(cos(a * 6.2831), sin(a * 6.2831));
  n += pow(0.5 + 0.5 * sin(a * 6.2831 * 9.0 + 2.2 * sin(a * 6.2831 * 2.0) + uT * 0.22), 3.0) * 0.6;
  n += pow(0.5 + 0.5 * sin(a * 6.2831 * 23.0 + 3.0 * sin(a * 6.2831 * 3.0 + 1.0) - uT * 0.35), 5.0) * 0.5;
  n += pow(0.5 + 0.5 * sin(a * 6.2831 * 41.0 + 4.0 * e.x), 8.0) * 0.25;
  float fall = pow(max(0.0, 1.0 - r / mix(0.3, 1.0, open)), 1.8);
  float body = exp(-r * r * 9.0) * 0.55;
  float burst = exp(-max(uSince, 0.0) * 2.6);
  vec3 c = mix(glowAt(a * 2.0 + r * 0.4 - uT * 0.03), vec3(1.0), 0.12 + 0.14 * burst * (1.0 - r));
  gl_FragColor = vec4(c * (n * fall * 0.8 + body * (0.3 + 0.2 * burst)) * open * uPower * (0.42 + 0.14 * burst) * (1.0 - 0.45 * uRain * burst) * (1.0 - 0.45 * uRest), 1.0);
}`,
};

/** ためている間、カードへ吸いこまれる光の筋 */
export const GATHER = {
  v: /* glsl */ `
attribute vec3 aSeed; uniform vec3 uHit; varying vec2 vUv; varying float vA; varying float vH;
vec3 at(float k) {
  float r = mix(0.12, 4.2 + aSeed.y * 1.6, pow(1.0 - k, 1.5));
  float a = aSeed.z * 6.2831 + k * k * 3.4;
  float tilt = (aSeed.x - 0.5) * 2.2;
  return uHit + vec3(cos(a) * r, sin(a) * r * cos(tilt), sin(a) * r * sin(tilt) * 0.8);
}
void main() {
  float sp = 0.75 + aSeed.y * 0.6;
  float raw = uFlow * sp + aSeed.x * 3.7;
  float k = fract(raw);
  vec3 a = (modelViewMatrix * vec4(at(k), 1.0)).xyz, b = (modelViewMatrix * vec4(at(max(0.0, k - 0.05 - 0.05 * k)), 1.0)).xyz;
  vec2 d = a.xy - b.xy; float l = max(length(d), 1e-3); d /= l;
  vec3 p = mix(b, a, position.x + 0.5);
  float w = 0.016 + 0.022 * aSeed.z;
  p.xy += vec2(-d.y, d.x) * position.y * w * 2.0 + d * (position.x) * w * 2.0;
  vUv = position.xy * 2.0; vH = aSeed.z;
  vA = smoothstep(0.0, 0.25, k) * step(uSince, 0.0) * smoothstep(0.1, 0.5, uT) * mix(0.35, 1.0, uCharge) * max(uHouse, 0.25);
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`,
  f: /* glsl */ `
varying vec2 vUv; varying float vA; varying float vH;
void main() {
  float x = 0.5 + 0.5 * vUv.x;
  float a = pow(max(0.0, 1.0 - abs(vUv.y)), 1.8) * pow(x, 2.2) * smoothstep(1.0, 0.92, x);
  gl_FragColor = vec4(mix(glowAt(vH), vec3(1.0), 0.35 + 0.5 * x * x) * a * vA * 1.5, 1.0);
}`,
};

/** URのカードを包む結晶。面ごとに割れて飛び散る。aC=面の中心 */
export const SHELL = {
  v: /* glsl */ `
attribute vec3 aC; attribute vec3 aB; attribute vec3 aSeed; uniform float uForm;
varying vec3 vN; varying vec3 vV; varying vec3 vB; varying float vA; varying float vS;
mat3 rot(vec3 k, float a) { float c = cos(a), s = sin(a), t = 1.0 - c; return mat3(t*k.x*k.x+c, t*k.x*k.y+s*k.z, t*k.x*k.z-s*k.y, t*k.x*k.y-s*k.z, t*k.y*k.y+c, t*k.y*k.z+s*k.x, t*k.x*k.z+s*k.y, t*k.y*k.z-s*k.x, t*k.z*k.z+c); }
void main() {
  float b = max(uSince, 0.0);
  float form = smoothstep(aSeed.x * 0.6, aSeed.x * 0.6 + 0.4, uForm);
  vec3 out3 = normalize(aC * vec3(1.0, 0.8, 1.4) + (aSeed - 0.5) * 0.5);
  float fly = (1.0 - exp(-b * 2.4)) * (2.2 + 4.5 * aSeed.y);
  mat3 R = rot(normalize(aSeed - 0.45), b * (2.0 + 5.0 * aSeed.z) * exp(-b * 0.5) + (1.0 - form) * 1.6);
  vec3 l = R * (position - aC) * mix(0.0, 1.0, form) * (1.0 - smoothstep(1.2, 2.4, b));
  /* はじける直前に、すきまから光がもれる */
  float strain = smoothstep(0.75, 1.0, uCharge) * step(uSince, 0.0) * 0.06;
  vec3 p = aC * (1.0 + strain) + l + out3 * (fly + (1.0 - form) * 1.4) - vec3(0.0, b * b * 0.35, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * (R * normal)); vV = normalize(-mv.xyz);
  vB = aB; vS = aSeed.y; vA = form * (1.0 - smoothstep(1.3, 2.3, b)) * smoothstep(0.3, 1.2, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
  f: /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vB; varying float vA; varying float vS;
void main() {
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
  float nv = dot(n, v), fres = pow(clamp(1.0 - nv, 0.0, 1.0), 2.2);
  vec3 r = reflect(-v, n);
  /* 会場の細長い照明が、面ごとに違う所で映る */
  float strip = smoothstep(0.90, 0.99, sin(r.y * 7.0 + vS * 4.0)) * 0.7 + pow(max(0.0, dot(r, normalize(vec3(0.4, 0.8, 0.5)))), 22.0) * 0.6;
  float e = min(vB.x, min(vB.y, vB.z)), w = fwidth(e);
  float edge = 1.0 - smoothstep(0.0, w * 1.1 + 0.004, e);
  /* 面の中で光が折れて見える、二重の反射 */
  float deep = smoothstep(0.55, 0.95, sin((r.x * 1.3 - r.y * 0.8 + vB.x * 0.5) * 9.0 + vS * 12.0));
  float bevel = exp(-e * 9.0);
  float leak = smoothstep(0.7, 1.0, uCharge) * step(uSince, 0.0);
  vec3 tint = aurora(nv * 0.9 + vS * 0.35 + r.y * 0.3);
  vec3 c = tint * (0.07 + fres * 0.7 + deep * 0.16 + bevel * 0.16) + vec3(1.0) * strip * 0.55 + mix(tint, vec3(1.0), 0.45) * edge * (0.30 + 0.75 * leak);
  gl_FragColor = vec4(c * vA * mix(1.0, 0.62, step(0.0, uSince)), 1.0);
}`,
};

/** 銀テープ。aBase=発射口、aVel=勢い。position.x が長さ方向 0..1、position.y が幅 ±0.5 */
export const TAPES = {
  v: /* glsl */ `
attribute vec3 aBase; attribute vec3 aVel; attribute vec3 aSeed;
varying vec3 vN; varying vec3 vV; varying float vA; varying float vH; varying float vL;
vec3 path(float t) {
  float k = 1.9, d = (1.0 - exp(-k * t)) / k;
  return aBase + aVel * d + vec3(0.0, -0.62 * (t - d), 0.0);
}
vec3 at(float s, float t) {
  float late = smoothstep(0.25, 1.7, t);
  vec3 p = path(max(0.0, t - s * mix(0.20, 0.10, late)));
  float f = 2.6 + aSeed.x * 3.4, ph = aSeed.y * 40.0;
  /* 勢いがなくなると、らせんにほどけながらひらひら落ちる */
  p += vec3(sin(s * f + ph + t * 2.1), -s * (1.2 + aSeed.z) * 0.62, cos(s * f * 0.9 + ph + t * 1.7)) * vec3(0.30, 1.0, 0.30) * late;
  p.x += sin(t * 1.3 + ph) * 0.18 * late;
  return p;
}
void main() {
  float t = uSince - 0.04 - aSeed.z * 0.16;
  float s = position.x;
  vec3 p = at(s, t), T = normalize(at(s + 0.03, t) - p + vec3(1e-4));
  float tw = s * (2.4 + 3.6 * aSeed.x) + t * (2.0 + 3.0 * aSeed.y) + aSeed.y * 20.0;
  vec3 W = normalize(cross(T, vec3(sin(tw), 0.35, cos(tw))));
  p += W * position.y * (0.042 + 0.016 * aSeed.x) * step(0.0, t);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * cross(T, W)); vV = normalize(-mv.xyz); vH = aSeed.y; vL = s;
  vA = step(0.0, t) * (1.0 - smoothstep(4.5, 7.0, t)) * smoothstep(0.5, 1.4, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
  f: /* glsl */ `
varying vec3 vN; varying vec3 vV; varying float vA; varying float vH; varying float vL;
void main() {
  if (vA < 0.02) discard;
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
  vec3 r = reflect(-v, n);
  /* 鏡のような薄い金属: 映る先が明るい照明なら白く、会場なら暗く、くっきり分かれる */
  float sky = smoothstep(-0.1, 0.55, r.y) * 0.55 + smoothstep(0.55, 0.62, sin(r.x * 9.0 + r.y * 5.0)) * 0.5;
  float hot = pow(max(0.0, dot(r, normalize(vec3(0.25, 0.75, 0.6)))), 26.0) * 2.2;
  vec3 m = mix(uCol, aurora(vH * 2.0 + vL * 0.35 + r.x * 0.25), uRain);
  vec3 c = m * (0.36 + 0.62 * sky) + mix(m, vec3(1.0), 0.75) * hot;
  c *= 1.0 - 0.3 * uRest;
  gl_FragColor = vec4(c, vA);
}`,
};

/** 紙ふぶき */
export const CONFETTI = {
  v: /* glsl */ `
attribute vec3 aSeed; attribute vec3 aVel; uniform vec3 uHit;
varying vec3 vN; varying vec3 vV; varying float vA; varying float vH;
void main() {
  float t = max(0.0, uSince - aSeed.z * 0.12), k = 2.3, d = (1.0 - exp(-k * t)) / k;
  vec3 c = uHit + aVel * d + vec3(sin(t * 1.9 + aSeed.x * 30.0) * 0.16, -0.5 * (t - d) * (0.7 + 0.6 * aSeed.y), cos(t * 1.6 + aSeed.y * 30.0) * 0.16);
  float a = t * (2.5 + 5.0 * aSeed.x) + aSeed.y * 40.0, b = t * (2.0 + 4.0 * aSeed.y) + aSeed.x * 40.0;
  vec3 X = vec3(cos(a), sin(a) * sin(b), sin(a) * cos(b)), Y = vec3(0.0, cos(b), -sin(b));
  vec3 p = c + (X * position.x * (0.6 + 0.6 * aSeed.z) + Y * position.y) * 0.075;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * cross(X, Y)); vV = normalize(-mv.xyz); vH = aSeed.y;
  vA = step(0.001, uSince) * (1.0 - smoothstep(5.0, 7.5, t)) * smoothstep(0.4, 1.2, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
  f: /* glsl */ `
varying vec3 vN; varying vec3 vV; varying float vA; varying float vH;
void main() {
  if (vA < 0.02) discard;
  vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
  float hot = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(0.2, 0.8, 0.55)))), 10.0);
  vec3 m = mix(vH < 0.3 ? mix(uOshi, vec3(1.0), 0.2) : uCol, aurora(vH * 3.0), uRain);
  gl_FragColor = vec4((m * (0.42 + 0.5 * abs(n.y)) + vec3(1.0) * hot * 0.9) * (1.0 - 0.3 * uRest), vA);
}`,
};

/** はじけた瞬間に広がる輪（空気のゆがみのような細い光） */
export const SHOCK = {
  v: HALO.v,
  f: /* glsl */ `
varying vec2 vP;
void main() {
  float r = length(vP), t = max(uSince, 0.0);
  float R = 1.0 - exp(-t * 3.4);
  float d = r - R;
  float ring = exp(-sq(d * 34.0)) + 0.10 * exp(-abs(d) * 5.0) * step(d, 0.0) + 0.4 * exp(-sq((r - R * 0.72) * 46.0));
  float a = atan(vP.y, vP.x) / 6.2831;
  gl_FragColor = vec4(mix(glowAt(a * 2.0), vec3(1.0), 0.18) * ring * mix(0.62, 0.42, uRain) * exp(-t * 3.6) * step(0.0, uSince), 1.0);
}`,
};

/** 会場にただよう光のほこり */
export const DUST = {
  v: /* glsl */ `
attribute vec3 aSeed; varying vec2 vUv; varying float vA; varying float vH;
void main() {
  vUv = position.xy * 2.0; vH = aSeed.x;
  vec3 p = vec3((aSeed.x - 0.5) * 7.0, mod(aSeed.y * 5.0 + uT * (0.05 + 0.1 * aSeed.z), 5.0), (aSeed.z - 0.35) * 10.0);
  p.x += sin(uT * 0.4 + aSeed.y * 20.0) * 0.2;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float tw = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uT * (0.8 + aSeed.y) + aSeed.x * 40.0), 3.0);
  vA = tw * smoothstep(0.6, 2.0, -mv.z) * (0.25 + 0.75 * smoothstep(0.0, 0.8, uSince)) * uHouse;
  mv.xy += position.xy * (0.05 + 0.09 * aSeed.z * aSeed.z);
  gl_Position = projectionMatrix * mv;
}`,
  f: /* glsl */ `
varying vec2 vUv; varying float vA; varying float vH;
void main() {
  float d = length(vUv);
  float a = pow(max(0.0, 1.0 - d), 3.0) + 0.5 * pow(max(0.0, 1.0 - abs(vUv.x)), 5.0) * max(0.0, 1.0 - abs(vUv.y) * 14.0) + 0.5 * pow(max(0.0, 1.0 - abs(vUv.y)), 5.0) * max(0.0, 1.0 - abs(vUv.x) * 14.0);
  gl_FragColor = vec4(mix(glowAt(vH), vec3(1.0), 0.5) * a * vA, 1.0);
}`,
};

/** カードの表。はじめは紋章の入った箔の面で、光の中から絵が見えてくる。uCell: 絵の中の自分の場所（左下と幅・高さ） */
export const FACE = {
  v: /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  f: /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform sampler2D uMap; uniform float uPrint, uHas, uGlare; uniform vec4 uCell;
/* 写真は明るさの変換ずみで届くので、画面の色に戻す */
vec3 toScreen(vec3 c) { return mix(1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, step(c, vec3(0.0031308))); }
vec3 artAt(vec2 u) { return toScreen(texture2D(uMap, uCell.xy + clamp(u, 0.004, 0.996) * uCell.zw).rgb); }
void main() {
  vec2 p = vUv - 0.5;
  vec3 n = normalize(vN), v = normalize(vV), r = reflect(-v, n);
  float slant = r.x * 0.9 + r.y * 0.5;
  vec3 g = glowAt(vUv.x * 0.5 + vUv.y * 0.6 + slant * 0.4);
  float an = atan(p.y * 1.4, p.x), rr = length(p * vec2(1.0, 1.4));
  float ray = pow(0.5 + 0.5 * sin(an * 11.0 + 1.6 * sin(an * 3.0) + uT * 0.8), 3.0) * 0.6 + pow(0.5 + 0.5 * sin(an * 26.0 - uT * 0.6), 6.0) * 0.4;
  /* 箔の地: ひし形の細かい面が、かたむきに合わせて1つずつ光る */
  vec2 q = vec2(p.x + p.y * 1.4, p.x - p.y * 1.4) * 13.0, id = floor(q), f = abs(fract(q) - 0.5);
  float tw = pow(0.5 + 0.5 * sin(hash2(id) * 40.0 + slant * 9.0 + uT * 2.4), 5.0);
  float line = smoothstep(0.455, 0.495, max(f.x, f.y));
  vec3 foil = g * (0.50 + 0.20 * tw + 0.18 * smoothstep(-0.5, 0.5, p.y)) + vec3(1.0) * tw * tw * 0.12 + mix(g, vec3(1.0), 0.5) * line * 0.26;
  /* 真ん中の紋章（カードの裏と同じ、編み目の輪とハート）。絵が出る直前に光って消える */
  vec2 m = p * vec2(1.0, 1.4); float mr = length(m), ma = atan(m.y, m.x);
  float w = 0.0035 + fwidth(mr) * 0.6;
  float mark = 0.0;
  mark += smoothstep(w, 0.0, abs(mr - 0.300)) + smoothstep(w * 1.6, 0.0, abs(mr - 0.150));
  mark += smoothstep(w, 0.0, abs(mr - 0.225 - 0.045 * cos(ma * 12.0)) * 0.55) + smoothstep(w, 0.0, abs(mr - 0.225 + 0.045 * cos(ma * 12.0)) * 0.55);
  vec2 hp = m * 9.5 + vec2(0.0, 0.12); float hx = hp.x * hp.x, hh = hx + hp.y * hp.y - 1.0;
  mark += smoothstep(0.06, -0.06, hh * hh * hh - hx * hp.y * hp.y * hp.y);
  foil = mix(foil, g * 0.30, 0.55 * smoothstep(0.33, 0.27, mr));
  foil += mix(g, vec3(1.0), 0.65) * min(mark, 1.0) * (0.55 + 0.35 * sin(uT * 3.0 + slant * 6.0));
  vec3 light = foil + mix(g, vec3(1.0), 0.6) * (ray * 0.42 * smoothstep(0.12, 0.45, rr) + 0.42 * exp(-sq(rr - 0.42) * 60.0) * 0.5);
  /* 絵が出る直前に、奥からその色の光が満ちる。白くつぶさず、箔の模様と紋章を残す */
  light = mix(light, mix(g, vec3(1.0), 0.45), smoothstep(0.0, 0.18, uPrint) * exp(-rr * rr * 7.0) * 0.62);
  vec2 bx = abs(p) - vec2(0.455, 0.467); float bd = abs(max(bx.x, bx.y * 1.4)), bd2 = abs(max(bx.x + 0.02, bx.y * 1.4 + 0.02));
  light = mix(light, vec3(1.0), smoothstep(0.008, 0.003, bd) * 0.9 + smoothstep(0.004, 0.001, bd2) * 0.5);
  float k = uPrint * uHas;
  float edge = k * 1.5 - length(p * vec2(1.0, 0.8)) * 0.9;
  float front = smoothstep(0.0, 0.35, edge);
  vec3 c = mix(light, artAt(vUv), front);
  c += mix(g, vec3(1.0), 0.6) * exp(-sq((edge - 0.15) * 7.0)) * (1.0 - k) * step(0.001, k) * 0.38;
  float s = p.x + p.y * 0.35 - uGlare;
  c += vec3(1.0) * (exp(-sq(s * 9.0)) * 0.42 + exp(-sq((s - 0.17) * 26.0)) * 0.25);
  gl_FragColor = vec4(c, 1.0);
}`,
};

/** 並んだカードの後ろの光と、めくれた瞬間にはじける光。uGlowOn: ふだんの光の強さ、uFlip: めくれてからの秒数 */
export const CARD_LIGHT = {
  v: HALO.v,
  f: /* glsl */ `
varying vec2 vP; uniform float uGlowOn, uFlip, uRank;
void main() {
  /* 板はカードの2.6倍。カードの形に沿った距離 */
  vec2 q = vP * vec2(1.3, 1.82);
  float d = length(max(abs(q) - vec2(0.46, 0.66), 0.0)) - 0.04;
  float a = atan(q.y, q.x) / 6.2831;
  vec3 g = glowAt(a * 2.0 + uT * 0.1);
  float halo = exp(-max(d, 0.0) * 7.5) * uGlowOn * (0.8 + 0.2 * sin(uT * 2.6));
  float t = max(uFlip, 0.0), on = step(0.0, uFlip);
  float ring = exp(-sq((length(q) - 0.35 - t * 2.6) * 9.0)) * exp(-t * 4.5);
  float ray = pow(0.5 + 0.5 * sin(a * 6.2831 * 12.0 + sin(a * 6.2831 * 5.0) * 1.5), 6.0) * exp(-length(q) * 1.3) * exp(-t * 3.2);
  vec2 c = vec2(a * 22.0, length(q) * 1.6 - t * 2.4); float h = hash(floor(c.x) + 3.0);
  float spark = exp(-sq((fract(c.x) - 0.5) * 7.0)) * exp(-sq((length(q) - 0.45 - t * (1.0 + 1.6 * h)) * 9.0)) * exp(-t * 3.4);
  vec3 col = g * halo + mix(g, vec3(1.0), 0.45) * on * (ring * 0.9 + ray * 0.9 + spark * 1.2) * uRank;
  gl_FragColor = vec4(col * smoothstep(1.0, 0.8, max(abs(vP.x), abs(vP.y))), 1.0);
}`,
};

/** 並んだカードの後ろを暗くする幕 */
export const DIM = {
  v: /* glsl */ `void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,
  f: /* glsl */ `uniform float uDark; void main() { gl_FragColor = vec4(vec3(0.004, 0.006, 0.022), uDark); }`,
};

/** 画面全体の光と、四すみの落ち着き（いちばん手前に描く） */
export const VEIL = {
  v: /* glsl */ `varying vec2 vP; void main() { vP = position.xy * 2.0; gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`,
  f: /* glsl */ `
varying vec2 vP; uniform float uFlash, uAspect;
void main() {
  float vig = smoothstep(0.75, 1.65, length(vP * vec2(0.8, 0.9))) * 0.55;
  vec3 c = mix(glowAt(0.15 + vP.y * 0.2), vec3(1.0), 0.12) * mix(0.86, 0.66, uRain);
  /* 真ん中ほど明るい、いまの色の光。下にある白い光も、このぶん色に寄る */
  float f = uFlash * mix(0.85, 0.35, smoothstep(0.0, 1.3, length(vP * vec2(uAspect, 1.0))));
  float read = uRest * (0.18 + 0.62 * smoothstep(0.15, -0.35, vP.y));
  gl_FragColor = vec4(c * f, max(f, max(vig, read) * (1.0 - f)));
}`,
};

/** はじけた瞬間の横長の光（レンズに入る強い照明） */
export const FLARE = {
  v: HALO.v,
  f: /* glsl */ `
varying vec2 vP;
void main() {
  float t = max(uSince, 0.0), on = step(0.0, uSince) * exp(-t * 3.0) + 0.0;
  float pre = smoothstep(0.82, 1.0, uCharge) * step(uSince, 0.0) * 0.35;
  float a = exp(-abs(vP.y) * 90.0) * exp(-abs(vP.x) * 2.6) + exp(-dot(vP, vP) * 160.0) * 0.6 + exp(-abs(vP.y) * 22.0) * exp(-abs(vP.x) * 6.0) * 0.4;
  gl_FragColor = vec4(mix(glowAt(0.3 + vP.x * 0.4), vec3(1.0), 0.3) * a * (0.6 * on + 0.7 * pre), 1.0);
}`,
};

/** 金属の部品（カードのふち・レア度の文字）。uTint: 0=いまの光の色、1=uMetal の色 */
export const METAL = {
  v: /* glsl */ `varying vec3 vN; varying vec3 vV; varying vec3 vO; void main() { vO = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  f: /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vO; uniform vec3 uMetal; uniform float uIris, uAlpha, uGlare, uLift;
void main() {
  vec3 n = normalize(vN), v = normalize(vV), r = reflect(-v, n);
  vec3 m = mix(uMetal, aurora(vO.x * 0.55 + vO.y * 0.35 + r.x * 0.35 + r.y * 0.2 + uT * 0.06) * 0.62 + 0.38, uIris);
  /* 平らな文字の面にも、丸みのある金属のような上下の映りこみを付ける */
  r.y = mix(r.y, 0.34 + vO.y * 1.05 + (r.y + r.x) * 0.25, uLift * step(0.6, abs(n.z)));
  /* 金属は斜めから見るほど白く光る */
  float fres = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 3.0);
  vec3 c = studio(r, m) * (1.0 + 0.55 * uLift) + m * m * 0.16 * uLift + mix(m, vec3(1.0), 0.6) * fres * 0.35;
  float s = vO.x + vO.y * 0.4 - uGlare;
  c += vec3(1.0) * exp(-sq(s * 5.0)) * 0.55;
  gl_FragColor = vec4(c, uAlpha);
}`,
};

/** カードの裏。紺の面に、箔押しの線（盛り上がりの向きつき） */
export const BACK = {
  v: /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vX; varying vec3 vY; varying vec3 vV; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); vY = normalize(normalMatrix * vec3(0.0, 1.0, 0.0)); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
  f: /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vX; varying vec3 vY; varying vec3 vV; uniform sampler2D uFoil, uBump;
void main() {
  float foil = texture2D(uFoil, vUv).a;
  vec3 b = texture2D(uBump, vUv).xyz * 2.0 - 1.0;
  vec3 n = normalize(vX * b.x + vY * b.y + vN * b.z), v = normalize(vV);
  vec2 p = vUv - 0.5;
  float q = length(p * vec2(1.0, 1.3));
  vec3 base = mix(mix(vec3(0.07, 0.10, 0.27), uOshi * 0.55, 0.55), vec3(0.018, 0.022, 0.075), smoothstep(0.05, 0.62, q));
  vec3 r0 = reflect(-v, normalize(vN));
  base += studio(r0, mix(uOshi, vec3(1.0), 0.3)) * 0.20;
  vec3 m = mix(mix(vec3(0.86, 0.90, 1.0), uCol, 0.75), aurora(vUv.x * 0.8 + vUv.y * 0.6 + r0.x * 0.4), uRain);
  vec3 c = mix(base * 1.25, studio(reflect(-v, n), m) * 1.3 + m * 0.12, foil);
  /* 真ん中のしるしから、ためた力が線を伝って光る */
  float run = smoothstep(q - 0.02, q + 0.10, uCharge * 0.95);
  c += m * foil * run * (0.35 + 0.75 * uCharge) + m * exp(-q * q * 26.0) * uCharge * uCharge * 0.22;
  gl_FragColor = vec4(c, 1.0);
}`,
};
