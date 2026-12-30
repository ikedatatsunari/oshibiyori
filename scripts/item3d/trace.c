// 小さな光線追跡（パストレーサー）。SSR・URのアイテムの絵を描くための自作の道具で、アプリには入らない。
// 形は三角形の集まり、光は環境の絵（正距円筒）だけ。金属・ガラス（分散つき）・塗装・花びら・光る物・ガラスの中の雲を描ける。
// gen.py が gcc -shared で作って ctypes で呼ぶ
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <omp.h>
typedef struct { float x, y, z; } V;
static inline V v3(float x, float y, float z) { V r = {x, y, z}; return r; }
static inline V add(V a, V b) { return v3(a.x + b.x, a.y + b.y, a.z + b.z); }
static inline V sub(V a, V b) { return v3(a.x - b.x, a.y - b.y, a.z - b.z); }
static inline V mul(V a, float s) { return v3(a.x * s, a.y * s, a.z * s); }
static inline V had(V a, V b) { return v3(a.x * b.x, a.y * b.y, a.z * b.z); }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline V cross(V a, V b) { return v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static inline V norm(V a) { float l = sqrtf(dot(a, a)); return mul(a, 1.f / (l > 1e-20f ? l : 1e-20f)); }
static inline float maxc(V a) { return fmaxf(a.x, fmaxf(a.y, a.z)); }
static inline V mix(V a, V b, float t) { return add(mul(a, 1 - t), mul(b, t)); }

typedef struct { uint64_t s; } R;
static inline float rnd(R *r) {
  uint64_t o = r->s; r->s = o * 6364136223846793005ULL + 1442695040888963407ULL;
  uint32_t x = (uint32_t)(((o >> 18u) ^ o) >> 27u), k = (uint32_t)(o >> 59u);
  x = (x >> k) | (x << ((-k) & 31));
  return (x >> 8) * (1.f / 16777216.f);
}

enum { PAINT, METAL, GLASS, GLOW, PETAL };
// 材質の数（gen.py の Mat と同じ並び）
typedef struct {
  float type, r, g, b, rough, ior, disp, absr, absg, absb, coat, coatRough, film, er, eg, eb, alpha, vol, spec, bump;
} Mat;
typedef struct { V lo, hi; int l, n; } Node;  // n>0: 葉（l は先頭）、n==0: 子は l と l+1
typedef struct {
  int nt; const float *v, *nn, *c; const int *m; const Mat *mat;
  Node *nodes; int *idx; V *p0, *e1, *e2;
  int ew, eh; const float *env; float *cdfy, *cdfx; float envSum;
  int gn; const float *grid; float gm[12];
} S;

static inline float area(V lo, V hi) { V d = sub(hi, lo); return d.x * d.y + d.y * d.z + d.z * d.x; }
static inline V vmin(V a, V b) { return v3(fminf(a.x, b.x), fminf(a.y, b.y), fminf(a.z, b.z)); }
static inline V vmax(V a, V b) { return v3(fmaxf(a.x, b.x), fmaxf(a.y, b.y), fmaxf(a.z, b.z)); }
static inline float ax(V a, int k) { return k == 0 ? a.x : k == 1 ? a.y : a.z; }

static int nn_;
static void split(S *s, int ni, int a, int n, V *cen, V *lo, V *hi) {
  Node *nd = &s->nodes[ni];
  V L = v3(1e9, 1e9, 1e9), H = v3(-1e9, -1e9, -1e9), cl = L, ch = H;
  for (int i = a; i < a + n; i++) { int t = s->idx[i]; L = vmin(L, lo[t]); H = vmax(H, hi[t]); cl = vmin(cl, cen[t]); ch = vmax(ch, cen[t]); }
  nd->lo = L; nd->hi = H; nd->l = a; nd->n = n;
  if (n <= 3) return;
  float best = area(L, H) * n; int bk = -1, bb = 0;
  for (int k = 0; k < 3; k++) {
    float w = ax(ch, k) - ax(cl, k); if (w < 1e-9f) continue;
    V bl[16], bh[16]; int bc[16] = {0};
    for (int i = 0; i < 16; i++) { bl[i] = v3(1e9, 1e9, 1e9); bh[i] = v3(-1e9, -1e9, -1e9); }
    for (int i = a; i < a + n; i++) { int t = s->idx[i]; int b = (int)(16 * (ax(cen[t], k) - ax(cl, k)) / w); if (b > 15) b = 15; bc[b]++; bl[b] = vmin(bl[b], lo[t]); bh[b] = vmax(bh[b], hi[t]); }
    float ra[16]; V l = v3(1e9, 1e9, 1e9), h = v3(-1e9, -1e9, -1e9); int c = 0;
    for (int i = 15; i > 0; i--) { l = vmin(l, bl[i]); h = vmax(h, bh[i]); c += bc[i]; ra[i] = c ? area(l, h) * c : 0; }
    l = v3(1e9, 1e9, 1e9); h = v3(-1e9, -1e9, -1e9); c = 0;
    for (int i = 0; i < 15; i++) { l = vmin(l, bl[i]); h = vmax(h, bh[i]); c += bc[i]; if (!c || c == n) continue; float q = area(l, h) * c + ra[i + 1]; if (q < best) { best = q; bk = k; bb = i; } }
  }
  if (bk < 0) { if (n <= 8) return; bk = 0; bb = -1; }
  int i = a, j = a + n - 1;
  if (bb >= 0) {
    float w = ax(ch, bk) - ax(cl, bk);
    while (i <= j) { int t = s->idx[i]; int b = (int)(16 * (ax(cen[t], bk) - ax(cl, bk)) / w); if (b > 15) b = 15; if (b <= bb) i++; else { s->idx[i] = s->idx[j]; s->idx[j--] = t; } }
  } else i = a + n / 2;
  int ln = nn_; nn_ += 2; int m = i - a;
  nd->l = ln; nd->n = 0;
  split(s, ln, a, m, cen, lo, hi); split(s, ln + 1, a + m, n - m, cen, lo, hi);
}
static void build(S *s) {
  int n = s->nt; V *cen = malloc(n * sizeof(V)), *lo = malloc(n * sizeof(V)), *hi = malloc(n * sizeof(V));
  s->idx = malloc(n * sizeof(int)); s->nodes = malloc((2 * n + 2) * sizeof(Node));
  s->p0 = malloc(n * sizeof(V)); s->e1 = malloc(n * sizeof(V)); s->e2 = malloc(n * sizeof(V));
  for (int i = 0; i < n; i++) {
    const float *p = s->v + i * 9; V a = v3(p[0], p[1], p[2]), b = v3(p[3], p[4], p[5]), c = v3(p[6], p[7], p[8]);
    lo[i] = vmin(a, vmin(b, c)); hi[i] = vmax(a, vmax(b, c)); cen[i] = mul(add(lo[i], hi[i]), .5f); s->idx[i] = i;
  }
  nn_ = 1; split(s, 0, 0, n, cen, lo, hi);
  for (int i = 0; i < n; i++) {
    const float *p = s->v + s->idx[i] * 9; V a = v3(p[0], p[1], p[2]);
    s->p0[i] = a; s->e1[i] = sub(v3(p[3], p[4], p[5]), a); s->e2[i] = sub(v3(p[6], p[7], p[8]), a);
  }
  free(cen); free(lo); free(hi);
}
static inline float box(const Node *n, V o, V i, float t) {
  float a = (n->lo.x - o.x) * i.x, b = (n->hi.x - o.x) * i.x, c = (n->lo.y - o.y) * i.y, d = (n->hi.y - o.y) * i.y, e = (n->lo.z - o.z) * i.z, f = (n->hi.z - o.z) * i.z;
  float t0 = fmaxf(fmaxf(fminf(a, b), fminf(c, d)), fmaxf(fminf(e, f), 0.f)), t1 = fminf(fminf(fmaxf(a, b), fmaxf(c, d)), fminf(fmaxf(e, f), t));
  return t0 <= t1 ? t0 : 1e30f;
}
typedef struct { float t, u, v; int tri; } H;
static int hit(const S *s, V o, V d, float tmax, H *h) {
  V i = v3(1.f / (fabsf(d.x) > 1e-12f ? d.x : 1e-12f), 1.f / (fabsf(d.y) > 1e-12f ? d.y : 1e-12f), 1.f / (fabsf(d.z) > 1e-12f ? d.z : 1e-12f));
  int st[64], sp = 0, cur = 0; h->t = tmax; h->tri = -1;
  if (box(&s->nodes[0], o, i, tmax) > 1e29f) return 0;
  for (;;) {
    const Node *n = &s->nodes[cur];
    if (n->n) {
      for (int k = n->l; k < n->l + n->n; k++) {
        V p = cross(d, s->e2[k]); float det = dot(s->e1[k], p); if (fabsf(det) < 1e-14f) continue;
        float inv = 1.f / det; V q = sub(o, s->p0[k]); float u = dot(q, p) * inv; if (u < 0 || u > 1) continue;
        V r = cross(q, s->e1[k]); float w = dot(d, r) * inv; if (w < 0 || u + w > 1) continue;
        float t = dot(s->e2[k], r) * inv; if (t > 1e-5f && t < h->t) { h->t = t; h->u = u; h->v = w; h->tri = s->idx[k]; }
      }
    } else {
      float a = box(&s->nodes[n->l], o, i, h->t), b = box(&s->nodes[n->l + 1], o, i, h->t);
      int x = n->l, y = n->l + 1; if (b < a) { float t = a; a = b; b = t; x = y; y = n->l; }
      if (a < 1e29f) { if (b < 1e29f) st[sp++] = y; cur = x; continue; }
    }
    if (!sp) break;
    cur = st[--sp];
  }
  return h->tri >= 0;
}

static inline V envAt(const S *s, V d) {
  float u = atan2f(d.x, d.z) * (0.5f / (float)M_PI) + .5f, w = acosf(fmaxf(-1, fminf(1, d.y))) / (float)M_PI;
  float fx = u * s->ew - .5f, fy = w * s->eh - .5f; int x = (int)floorf(fx), y = (int)floorf(fy); fx -= x; fy -= y;
  V r = v3(0, 0, 0);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
    int xx = (x + i + s->ew) % s->ew, yy = y + j; if (yy < 0) yy = 0; if (yy >= s->eh) yy = s->eh - 1;
    const float *e = s->env + (yy * s->ew + xx) * 3; float k = (i ? fx : 1 - fx) * (j ? fy : 1 - fy);
    r = add(r, mul(v3(e[0], e[1], e[2]), k));
  }
  return r;
}
static void envBuild(S *s) {
  s->cdfy = malloc(s->eh * sizeof(float)); s->cdfx = malloc(s->ew * s->eh * sizeof(float)); double t = 0;
  for (int y = 0; y < s->eh; y++) {
    double r = 0; float st = sinf((float)M_PI * (y + .5f) / s->eh);
    for (int x = 0; x < s->ew; x++) { const float *e = s->env + (y * s->ew + x) * 3; r += (e[0] + e[1] + e[2] + 1e-4) * st; s->cdfx[y * s->ew + x] = r; }
    for (int x = 0; x < s->ew; x++) s->cdfx[y * s->ew + x] /= r;
    t += r; s->cdfy[y] = t;
  }
  for (int y = 0; y < s->eh; y++) s->cdfy[y] /= t;
  s->envSum = t;
}
static int find(const float *c, int n, float u) { int a = 0, b = n - 1; while (a < b) { int m = (a + b) / 2; if (c[m] < u) a = m + 1; else b = m; } return a; }
static inline float envPdf(const S *s, V d) {
  float u = atan2f(d.x, d.z) * (0.5f / (float)M_PI) + .5f, w = acosf(fmaxf(-1, fminf(1, d.y))) / (float)M_PI;
  int x = (int)(u * s->ew), y = (int)(w * s->eh); if (x >= s->ew) x = s->ew - 1; if (y >= s->eh) y = s->eh - 1;
  const float *e = s->env + (y * s->ew + x) * 3;
  return (e[0] + e[1] + e[2] + 1e-4f) / s->envSum * s->ew * s->eh / (2 * (float)M_PI * (float)M_PI);
}
static inline V envSample(const S *s, R *r, float *pdf) {
  int y = find(s->cdfy, s->eh, rnd(r)), x = find(s->cdfx + y * s->ew, s->ew, rnd(r));
  float ph = ((x + rnd(r)) / s->ew - .5f) * 2 * (float)M_PI, th = (y + rnd(r)) / s->eh * (float)M_PI, st = sinf(th);
  V d = v3(sinf(ph) * st, cosf(th), cosf(ph) * st); *pdf = envPdf(s, d); return d;
}

static inline void basis(V n, V *t, V *b) {
  float sg = copysignf(1.f, n.z), a = -1.f / (sg + n.z), k = n.x * n.y * a;
  *t = v3(1 + sg * n.x * n.x * a, sg * k, -sg * n.x); *b = v3(k, sg + n.y * n.y * a, -n.y);
}
static inline V toW(V n, V l) { V t, b; basis(n, &t, &b); return add(add(mul(t, l.x), mul(b, l.y)), mul(n, l.z)); }
static inline V cosDir(V n, R *r) { float a = 2 * (float)M_PI * rnd(r), u = rnd(r), q = sqrtf(u); return toW(n, v3(q * cosf(a), q * sinf(a), sqrtf(1 - u))); }
// 見える向きの小さな面だけを選ぶ GGX
static V ggxH(V n, V wo, float al, R *r) {
  V t, b; basis(n, &t, &b); V l = v3(dot(wo, t), dot(wo, b), dot(wo, n));
  V vh = norm(v3(al * l.x, al * l.y, l.z)); float ls = vh.x * vh.x + vh.y * vh.y;
  V T1 = ls > 1e-9f ? mul(v3(-vh.y, vh.x, 0), 1 / sqrtf(ls)) : v3(1, 0, 0), T2 = cross(vh, T1);
  float u = sqrtf(rnd(r)), ph = 2 * (float)M_PI * rnd(r), a = u * cosf(ph), c = u * sinf(ph), sk = .5f * (1 + vh.z);
  c = (1 - sk) * sqrtf(fmaxf(0, 1 - a * a)) + sk * c;
  V h = add(add(mul(T1, a), mul(T2, c)), mul(vh, sqrtf(fmaxf(0, 1 - a * a - c * c))));
  h = norm(v3(al * h.x, al * h.y, fmaxf(1e-6f, h.z)));
  return add(add(mul(t, h.x), mul(b, h.y)), mul(n, h.z));
}
static inline float G1(float c, float al) { float c2 = c * c; return 2 * c / (c + sqrtf(al * al + (1 - al * al) * c2)); }
static inline float D(float c, float al) { float a2 = al * al, k = c * c * (a2 - 1) + 1; return a2 / ((float)M_PI * k * k); }
static float fres(float c, float eta) {  // eta = 出る側/入る側
  float g = eta * eta - 1 + c * c; if (g < 0) return 1; g = sqrtf(g);
  float a = (g - c) / (g + c), b = (c * (g + c) - 1) / (c * (g - c) + 1); return .5f * a * a * (1 + b * b);
}
// 薄い膜の虹色（厚さ nm）
static V film(float c, float nm) {
  float ct = sqrtf(1 - (1 - c * c) / (1.33f * 1.33f)), d = 2 * 1.33f * nm * ct;
  return v3(.5f + .5f * cosf(2 * (float)M_PI * d / 650), .5f + .5f * cosf(2 * (float)M_PI * d / 532), .5f + .5f * cosf(2 * (float)M_PI * d / 450));
}
static inline float gridAt(const S *s, V p, V *e) {
  const float *m = s->gm; int n = s->gn;
  float x = (m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3]) * n - .5f, y = (m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7]) * n - .5f, z = (m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11]) * n - .5f;
  *e = v3(0, 0, 0); if (x < 0 || y < 0 || z < 0 || x >= n - 1 || y >= n - 1 || z >= n - 1) return 0;
  int i = (int)x, j = (int)y, k = (int)z; x -= i; y -= j; z -= k; float a = 0;
  for (int q = 0; q < 8; q++) {
    int dx = q & 1, dy = (q >> 1) & 1, dz = q >> 2; float w = (dx ? x : 1 - x) * (dy ? y : 1 - y) * (dz ? z : 1 - z);
    const float *g = s->grid + (((k + dz) * n + (j + dy)) * n + (i + dx)) * 4; *e = add(*e, mul(v3(g[0], g[1], g[2]), w)); a += g[3] * w;
  }
  return a;
}
// 影の光線。ガラスは色をつけて通す
static V shadow(const S *s, V o, V d) {
  V t = v3(1, 1, 1); H h;
  for (int k = 0; k < 8; k++) {
    if (!hit(s, o, d, 1e9f, &h)) return t;
    const Mat *m = &s->mat[s->m[h.tri]];
    if ((int)m->type == GLASS) { t = had(t, mul(v3(expf(-m->absr * .3f), expf(-m->absg * .3f), expf(-m->absb * .3f)), .9f)); }
    else return v3(0, 0, 0);
    o = add(o, mul(d, h.t + 1e-4f));
  }
  return v3(0, 0, 0);
}
static V waveColor(float l) {  // 0=赤 1=紫。平均すると白になる
  V c = v3(fmaxf(0, 1 - fabsf(l - .17f) * 3.f) + .18f * fmaxf(0, 1 - fabsf(l - .95f) * 6), fmaxf(0, 1 - fabsf(l - .5f) * 3.f), fmaxf(0, 1 - fabsf(l - .82f) * 3.f));
  return v3(c.x / .332f, c.y / .3333f, c.z / .325f);
}

static V path(const S *s, V o, V d, R *r, float *alpha, V *an, V *aa, int depth, float lam0) {
  V L = v3(0, 0, 0), T = v3(1, 1, 1); float bp = -1; int med = -1; float lam = -1; int spec = 1; *alpha = 0;
  for (int k = 0; k < depth; k++) {
    H h; int ok = hit(s, o, d, 1e9f, &h);
    if (ok && med >= 0) {
      const Mat *m = &s->mat[med];
      if (m->vol > 0) {
        int n = 28; float dt = h.t / n, j = rnd(r);
        for (int q = 0; q < n; q++) { V e; float a = gridAt(s, add(o, mul(d, (q + j) * dt)), &e); L = add(L, mul(had(T, e), dt * m->vol)); T = mul(T, expf(-a * dt)); }
      }
      T = had(T, v3(expf(-m->absr * h.t), expf(-m->absg * h.t), expf(-m->absb * h.t)));
    }
    if (!ok) {
      if (k == 0) return L;
      V e = envAt(s, d); float w = 1;
      if (!spec && bp > 0) { float p = envPdf(s, d); w = bp * bp / (bp * bp + p * p); }
      V c = mul(had(T, e), w); float mx = maxc(c), lim = k > 1 ? 9.f : 40.f; if (mx > lim) c = mul(c, lim / mx);
      return add(L, c);
    }
    const Mat *m = &s->mat[s->m[h.tri]]; int ty = (int)m->type;
    const float *N = s->nn + h.tri * 9, *C = s->c + h.tri * 9, *P = s->v + h.tri * 9; float u = h.u, w = h.v, q = 1 - u - w;
    V n = norm(v3(N[0] * q + N[3] * u + N[6] * w, N[1] * q + N[4] * u + N[7] * w, N[2] * q + N[5] * u + N[8] * w));
    V vc = v3(C[0] * q + C[3] * u + C[6] * w, C[1] * q + C[4] * u + C[7] * w, C[2] * q + C[5] * u + C[8] * w);
    V a = v3(P[0], P[1], P[2]), gn = norm(cross(sub(v3(P[3], P[4], P[5]), a), sub(v3(P[6], P[7], P[8]), a)));
    V p = add(o, mul(d, h.t)), wo = mul(d, -1); V col = had(v3(m->r, m->g, m->b), vc);
    if (dot(gn, n) < 0) gn = mul(gn, -1);
    int in = dot(gn, wo) < 0; if (in) { gn = mul(gn, -1); n = mul(n, -1); }
    if (m->bump > 0) {  // 細かなきらめき（ラメ・叩き目）
      int hx = (int)floorf(p.x * 90) * 73856093 ^ (int)floorf(p.y * 90) * 19349663 ^ (int)floorf(p.z * 90) * 83492791; R z = {(uint64_t)(uint32_t)hx * 2654435761ULL + 7}; rnd(&z);
      n = norm(add(n, mul(v3(rnd(&z) - .5f, rnd(&z) - .5f, rnd(&z) - .5f), m->bump)));
    }
    if (dot(n, wo) < 1e-3f) n = norm(add(n, mul(wo, 1e-3f - dot(n, wo) + 1e-3f)));
    float cn = fmaxf(1e-3f, dot(n, wo));
    if (k == 0) { *alpha = m->alpha; *an = n; *aa = ty == GLASS ? v3(1, 1, 1) : col; }
    V em = had(v3(m->er, m->eg, m->eb), vc);
    if (maxc(em) > 0) L = add(L, had(T, em));
    if (ty == GLOW) return L;
    float up = 1e-4f;
    if (ty == GLASS) {
      float ior = m->ior;
      if (m->disp > 0) { if (lam < 0) { lam = lam0; T = had(T, waveColor(lam)); } ior += m->disp * (lam - .5f); }
      float eta = in ? 1 / ior : ior, al = m->rough * m->rough; V hh = al > 1e-4f ? ggxH(n, wo, al, r) : n;
      float c = dot(hh, wo); if (c < 1e-4f) c = 1e-4f; float F = fres(c, eta);
      if (k == 0 && depth > 4) {  // 表面の映り込みは、中を通る光と分けて必ず両方たどる（ざらつきが減る）
        V rd = norm(sub(mul(hh, 2 * c), wo)); if (dot(rd, gn) <= 0) rd = norm(sub(rd, mul(gn, 2 * dot(rd, gn))));
        V rt = m->film > 0 && !in ? mix(v3(1, 1, 1), mul(film(c, m->film), 1.6f), .75f) : v3(1, 1, 1); H q; V ro = add(p, mul(gn, up));
        if (!hit(s, ro, rd, 1e9f, &q)) L = add(L, mul(had(rt, envAt(s, rd)), F));
        else { float A; V x, y; L = add(L, mul(had(rt, path(s, ro, rd, r, &A, &x, &y, 4, lam0)), F)); }
        T = mul(T, 1 - F); F = -1;
      }
      if (rnd(r) < F) { if (m->film > 0 && !in) T = had(T, mix(v3(1, 1, 1), mul(film(c, m->film), 1.6f), .75f)); d = norm(sub(mul(hh, 2 * c), wo)); if (dot(d, gn) <= 0) d = norm(sub(d, mul(gn, 2 * dot(d, gn)))); o = add(p, mul(gn, up)); }
      else { float ct = sqrtf(fmaxf(0, 1 - (1 - c * c) / (eta * eta))); d = norm(sub(mul(sub(mul(hh, c), wo), 1 / eta), mul(hh, ct))); o = sub(p, mul(gn, up)); med = in ? -1 : s->m[h.tri]; T = had(T, vc); }
      spec = 1; bp = -1;
    } else {
      // 上塗り（クリア）
      if (m->coat > 0) {
        float cal = fmaxf(1e-3f, m->coatRough * m->coatRough); V hh = ggxH(n, wo, cal, r); float c = fmaxf(1e-3f, dot(hh, wo)), F = fres(c, 1.5f) * m->coat;
        if (rnd(r) < F) { d = sub(mul(hh, 2 * c), wo); if (dot(d, gn) <= 0) d = norm(sub(d, mul(gn, 2 * dot(d, gn)))); if (m->film > 0) T = had(T, mul(film(c, m->film), 1.5f)); o = add(p, mul(gn, up)); spec = 1; bp = -1; goto next; }
      }
      if (ty == METAL) {
        float al = fmaxf(1e-3f, m->rough * m->rough); V f0 = col; if (m->film > 0) f0 = had(f0, mix(v3(1, 1, 1), mul(film(cn, m->film), 1.5f), .8f));
        if (al > .02f) {  // 粗い金属は光を直接ねらう
          float pdf; V l = envSample(s, r, &pdf); float nl = dot(n, l);
          if (nl > 0 && dot(gn, l) > 0) {
            V hh = norm(add(l, wo)); float nh = dot(n, hh), vh = fmaxf(1e-4f, dot(wo, hh)), Dv = D(nh, al), g = G1(cn, al);
            V F = add(f0, mul(sub(v3(1, 1, 1), f0), powf(1 - vh, 5))); float bpdf = Dv * g / (4 * cn), mis = pdf * pdf / (pdf * pdf + bpdf * bpdf);
            V sh = shadow(s, add(p, mul(gn, up)), l);
            if (maxc(sh) > 0) { V cc = mul(had(had(had(T, F), sh), envAt(s, l)), Dv * g * G1(nl, al) / (4 * cn) / pdf * mis); float mx = maxc(cc); if (mx > 12) cc = mul(cc, 12 / mx); L = add(L, cc); }
          }
          spec = 0;
        } else spec = 1;
        V hh = ggxH(n, wo, al, r); float c = fmaxf(1e-4f, dot(hh, wo)); d = sub(mul(hh, 2 * c), wo); if (dot(d, gn) <= 0) d = norm(sub(d, mul(gn, 2 * dot(d, gn)))); float nl = dot(n, d); if (nl <= 0) return L;
        T = had(T, mul(add(f0, mul(sub(v3(1, 1, 1), f0), powf(1 - c, 5))), G1(nl, al))); bp = D(dot(n, hh), al) * G1(cn, al) / (4 * cn); o = add(p, mul(gn, up));
      } else {
        float thr = ty == PETAL ? m->spec : 0; V sn = n, sg = gn; if (thr > 0 && rnd(r) < thr) { sn = mul(n, -1); sg = mul(gn, -1); }
        V po = add(p, mul(sg, up)); float pdf; V l = envSample(s, r, &pdf); float nl = dot(sn, l);
        if (nl > 0 && dot(sg, l) > 0) { V sh = shadow(s, po, l); if (maxc(sh) > 0) { float bpdf = nl / (float)M_PI, mis = pdf * pdf / (pdf * pdf + bpdf * bpdf); V cc = mul(had(had(had(T, col), sh), envAt(s, l)), nl / (float)M_PI / pdf * mis); float mx = maxc(cc); if (mx > 12) cc = mul(cc, 12 / mx); L = add(L, cc); } }
        d = cosDir(sn, r); if (dot(d, sg) <= 0) return L; bp = fmaxf(1e-4f, dot(sn, d)) / (float)M_PI; T = had(T, col); o = po; spec = 0;
      }
    }
  next:
    if (k > 3) { float pr = fminf(.96f, maxc(T)); if (rnd(r) > pr) return L; T = mul(T, 1 / pr); }
  }
  return L;
}

// cam: 位置3 目標3 上3 画角 絞り ピントの距離 横のずれ
int render(int nt, const float *v, const float *n, const float *c, const int *m, const Mat *mat, int ew, int eh, const float *env, int gn, const float *grid, const float *gm,
           const float *cam, int W, int Hh, int spp, int depth, int seed, float *out, float *aux) {
  S s = {.nt = nt, .v = v, .nn = n, .c = c, .m = m, .mat = mat, .ew = ew, .eh = eh, .env = env, .gn = gn, .grid = grid}; if (gn) memcpy(s.gm, gm, sizeof s.gm);
  build(&s); envBuild(&s);
  V e = v3(cam[0], cam[1], cam[2]), t = v3(cam[3], cam[4], cam[5]), f = norm(sub(t, e)), rt = norm(cross(f, v3(cam[6], cam[7], cam[8]))), up = cross(rt, f);
  float th = tanf(cam[9] * .5f * (float)M_PI / 180), as = (float)W / Hh; int g = (int)sqrtf(spp); if (g < 1) g = 1; int tot = g * g;
#pragma omp parallel for schedule(dynamic, 2)
  for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) {
    R r = {((uint64_t)(y * W + x) * 9781ULL + seed * 6271ULL) * 0x9E3779B97F4A7C15ULL + 1}; rnd(&r); rnd(&r);
    V sum = v3(0, 0, 0), sn = sum, sa = sum; float al = 0, j0 = rnd(&r);
    for (int i = 0; i < tot; i++) {
      // 画素の外まで少しにじませる（三角の重み）
      float a = (i % g + rnd(&r)) / g * 2, b = (i / g + rnd(&r)) / g * 2; a = a < 1 ? sqrtf(a) - 1 : 1 - sqrtf(2 - a); b = b < 1 ? sqrtf(b) - 1 : 1 - sqrtf(2 - b);
      float px = ((x + .5f + a * .8f) / W * 2 - 1) * th * as, py = (1 - (y + .5f + b * .8f) / Hh * 2) * th;
      V d = add(f, add(mul(rt, px), mul(up, py))), o = e;
      if (cam[10] > 0) { float q = sqrtf(rnd(&r)) * cam[10], w = 2 * (float)M_PI * rnd(&r); V fp = add(e, mul(d, cam[11])); o = add(e, add(mul(rt, q * cosf(w)), mul(up, q * sinf(w)))); d = sub(fp, o); }
      float A; V N = v3(0, 0, 0), C = N, L = path(&s, o, norm(d), &r, &A, &N, &C, depth, fmodf(i * 0.61803398875f + j0, 1.f));
      if (!(L.x + L.y + L.z < 1e6f)) L = v3(0, 0, 0);
      if (A > 0) { sum = add(sum, mul(L, A)); al += A; sn = add(sn, N); sa = add(sa, C); }
    }
    float k = 1.f / tot, *q = out + (y * W + x) * 4, *z = aux + (y * W + x) * 6;
    q[0] = sum.x * k; q[1] = sum.y * k; q[2] = sum.z * k; q[3] = al * k; z[0] = sn.x * k; z[1] = sn.y * k; z[2] = sn.z * k; z[3] = sa.x * k; z[4] = sa.y * k; z[5] = sa.z * k;
  }
  free(s.nodes); free(s.idx); free(s.p0); free(s.e1); free(s.e2); free(s.cdfx); free(s.cdfy); return 0;
}

// 形と色の境目をまたがずに、ざらつきだけをならす（out は色×不透明度）
void denoise(int W, int Hh, const float *in, const float *aux, float *out, int rad, float kc, float kn) {
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) {
    const float *c = in + (y * W + x) * 4, *a = aux + (y * W + x) * 6; float s[3] = {0}, tw = 0;
    for (int j = -rad; j <= rad; j++) for (int i = -rad; i <= rad; i++) {
      int xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= Hh) continue;
      const float *b = aux + (yy * W + xx) * 6; float dn = 0, da = 0; for (int k = 0; k < 3; k++) { dn += (a[k] - b[k]) * (a[k] - b[k]); da += (a[k + 3] - b[k + 3]) * (a[k + 3] - b[k + 3]); }
      // 3×3 のかたまりで比べる
      float dc = 0; int nc = 0;
      for (int q = -1; q <= 1; q++) for (int p = -1; p <= 1; p++) {
        int x1 = x + p, y1 = y + q, x2 = xx + p, y2 = yy + q; if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0 || x1 >= W || x2 >= W || y1 >= Hh || y2 >= Hh) continue;
        const float *e = in + (y1 * W + x1) * 4, *f = in + (y2 * W + x2) * 4; for (int k = 0; k < 4; k++) { float g = sqrtf(fmaxf(0, e[k])) - sqrtf(fmaxf(0, f[k])); dc += g * g; } nc++;
      }
      float w = expf(-(dc / nc) * kc - (dn + da) * kn - (i * i + j * j) / (float)(rad * rad)); const float *d = in + (yy * W + xx) * 4;
      s[0] += d[0] * w; s[1] += d[1] * w; s[2] += d[2] * w; tw += w;
    }
    float *o = out + (y * W + x) * 4; for (int k = 0; k < 3; k++) o[k] = s[k] / tw; o[3] = c[3];
  }
}
