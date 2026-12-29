extern void Filter1(unsigned char*, int); extern void Filter2(unsigned char*, int); extern int Sum3(const int*, int); extern void Clamp4(int*, int, int, int);
extern const char* kErr1; extern const char* kErr2;
int app_entry(unsigned char* p, int* a, int n) { Filter1(p, n); Filter2(p, n); Clamp4(a, n, 0, 9); return Sum3(a, n) + (int)kErr1[0] + (int)kErr2[0]; }
