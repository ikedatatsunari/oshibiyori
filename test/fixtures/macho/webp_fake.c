const char* kErr1 = "Truncated header.";
const char* kErr2 = "Incorrect keyframe parameters.";
int WebPGetDecoderVersion(void) { return 0x010600; }
int WebPGetEncoderVersion(void) { return 0x010600; }
void Filter1(unsigned char* p, int n) { for (int i = 1; i < n; i++) p[i] = (unsigned char)((p[i] * 3 + p[i - 1] * 5) >> 3); }
void Filter2(unsigned char* p, int n) { for (int i = 2; i < n; i++) p[i] ^= (unsigned char)(p[i - 2] + (p[i - 1] << 1)); }
int Sum3(const int* a, int n) { int s = 0; for (int i = 0; i < n; i++) s += a[i] * (i & 7) - (a[i] >> 2); return s; }
void Clamp4(int* a, int n, int lo, int hi) { for (int i = 0; i < n; i++) a[i] = a[i] < lo ? lo : a[i] > hi ? hi : a[i]; }
