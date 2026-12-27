# check-ipa-libs のテスト用の小さな Mach-O（自作）

libwebp のふりをした自作の C（webp_fake.c と、1か所だけ違う webp_old.c）を、iPhone 用（arm64）に組んだもの。
本物の libwebp のコードは入っていない。作り直すとき:

    clang -target arm64-apple-ios16 -Os -c webp_fake.c -o webp_fake.o
    clang -target arm64-apple-ios16 -Os -c webp_old.c -o webp_old.o
    clang -target arm64-apple-ios16 -Os -c main.c -o main.o
    llvm-ar rcs liblibwebp.a webp_fake.o
    lld -flavor darwin -arch arm64 -platform_version ios 16.0 16.0 -dylib -undefined dynamic_lookup -dead_strip -exported_symbol _app_entry -x main.o liblibwebp.a -o app-new
    lld -flavor darwin -arch arm64 -platform_version ios 16.0 16.0 -dylib -undefined dynamic_lookup -dead_strip -exported_symbol _app_entry -x main.o webp_old.o -o app-old

app-new / app-old は名前（シンボル）を消してあり、版を返す関数はリンクで消えている（本物のアプリと同じ形）。
