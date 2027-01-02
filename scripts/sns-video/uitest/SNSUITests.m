// SNS用の動画のための操作の台本（iOSシミュレータ）。アプリのコードには触れず、外から指の操作だけを行う。
// 場面ごとに1つのテスト。どれかが止まっても、ほかの場面は続けて撮れる。録画は record.py が simctl で行う。
#import <XCTest/XCTest.h>
#import <UIKit/UIKit.h>
#import <objc/runtime.h>

static NSString *const kBundle = @"jp.oshikinenbi.app";
static NSString *const kStar = @"星形チャーム";

@interface SNSUITests : XCTestCase
@property (nonatomic, strong) XCUIApplication *app;
@property (nonatomic) CGSize size;
@end

@implementation SNSUITests

#pragma mark - 準備

// 画面がいつも少し動いているアプリなので、「動きが止まるまで待つ」を待たない（待つと1回の操作に1分かかることがある）
+ (void)setUp {
    [super setUp];
    Class c = NSClassFromString(@"XCUIApplicationProcess");
    if (!c) return;
    Method a = class_getInstanceMethod(c, NSSelectorFromString(@"waitForQuiescenceIncludingAnimationsIdle:isPreEvent:"));
    if (a) method_setImplementation(a, imp_implementationWithBlock(^(id me, BOOL x, BOOL y) {}));
    Method b = class_getInstanceMethod(c, NSSelectorFromString(@"waitForQuiescenceIncludingAnimationsIdle:"));
    if (b) method_setImplementation(b, imp_implementationWithBlock(^(id me, BOOL x) {}));
}

- (void)setUp {
    [super setUp];
    self.continueAfterFailure = NO;
    self.app = [[XCUIApplication alloc] initWithBundleIdentifier:kBundle];
    [self.app launch];
    [self rest:4];
    [self closeSystemAlert];
}

- (void)tearDown {
    if (self.testRun.failureCount > 0) {
        [self shot:[NSString stringWithFormat:@"stopped_%@", self.sceneName]];
        NSString *tree = [self.app debugDescription];
        [tree writeToFile:[self path:[NSString stringWithFormat:@"stopped_%@.txt", self.sceneName]] atomically:YES encoding:NSUTF8StringEncoding error:NULL];
    }
    // 3Dを見せたまま終わると、アプリは「途中で落ちた」と数えて次から平面にする。先にホーム画面へ戻してから終える
    [[XCUIDevice sharedDevice] pressButton:XCUIDeviceButtonHome];
    [self rest:2];
    [self.app terminate];
    [super tearDown];
}

- (NSString *)sceneName {
    NSString *n = [self.name stringByTrimmingCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@"-[]"]];
    return [[n componentsSeparatedByString:@" "] lastObject];
}

#pragma mark - 道具

- (NSString *)path:(NSString *)file {
    NSString *dir = [NSProcessInfo processInfo].environment[@"SNS_OUT"];
    return [(dir.length ? dir : NSTemporaryDirectory()) stringByAppendingPathComponent:file];
}

- (void)rest:(NSTimeInterval)s {
    [NSThread sleepForTimeInterval:s];
}

/// 場面の切れ目の時刻を残す（あとで前後を切るときの目安）
- (void)mark:(NSString *)what {
    NSString *line = [NSString stringWithFormat:@"%.3f %@ %@\n", [[NSDate date] timeIntervalSince1970], self.sceneName, what];
    NSLog(@"SNSMARK %@", line);
    NSString *p = [self path:@"marks.txt"];
    if (![[NSFileManager defaultManager] fileExistsAtPath:p]) [[NSFileManager defaultManager] createFileAtPath:p contents:nil attributes:nil];
    NSFileHandle *h = [NSFileHandle fileHandleForWritingAtPath:p];
    [h seekToEndOfFile];
    [h writeData:[line dataUsingEncoding:NSUTF8StringEncoding]];
    [h closeFile];
}

- (void)shot:(NSString *)name {
    XCUIScreenshot *s = [[XCUIScreen mainScreen] screenshot];
    [s.PNGRepresentation writeToFile:[self path:[name stringByAppendingString:@".png"]] atomically:YES];
}

- (XCUIElement *)button:(NSString *)format, ... {
    va_list args;
    va_start(args, format);
    NSPredicate *p = [NSPredicate predicateWithFormat:format arguments:args];
    va_end(args);
    return [[self.app.buttons matchingPredicate:p] firstMatch];
}

- (XCUIElement *)named:(NSString *)label {
    return [self button:@"label == %@", label];
}

- (BOOL)wait:(XCUIElement *)e for:(NSTimeInterval)s {
    NSDate *until = [NSDate dateWithTimeIntervalSinceNow:s];
    while ([until timeIntervalSinceNow] > 0) {
        if (e.exists) return YES;
        [self closeSystemAlert];
        [self rest:0.3];
    }
    return e.exists;
}

- (void)need:(XCUIElement *)e for:(NSTimeInterval)s what:(NSString *)what {
    XCTAssertTrue([self wait:e for:s], @"見つからない: %@", what);
}

- (XCUICoordinate *)x:(CGFloat)x y:(CGFloat)y {
    return [[self.app coordinateWithNormalizedOffset:CGVectorMake(0, 0)] coordinateWithOffset:CGVectorMake(x, y)];
}

- (CGSize)screen {
    if (self.size.width < 1) self.size = self.app.frame.size;
    return self.size;
}

- (void)tapRect:(CGRect)r {
    [[self x:CGRectGetMidX(r) y:CGRectGetMidY(r)] tap];
}

/// 見えている所のまん中を押す
- (void)press:(XCUIElement *)e {
    [self tapRect:e.frame];
}

/// 指でなぞる。割合（0〜1）で場所を、点／秒で速さを決める
- (void)dragX:(CGFloat)x1 y:(CGFloat)y1 toX:(CGFloat)x2 y:(CGFloat)y2 speed:(CGFloat)v {
    CGSize s = self.screen;
    [[self x:x1 * s.width y:y1 * s.height] pressForDuration:0.05 thenDragToCoordinate:[self x:x2 * s.width y:y2 * s.height] withVelocity:v thenHoldForDuration:0.1];
}

/// iOS の知らせ（通知の許可など）が出ていたら、許可しない方で閉じる
- (void)closeSystemAlert {
    XCUIApplication *sb = [[XCUIApplication alloc] initWithBundleIdentifier:@"com.apple.springboard"];
    XCUIElement *alert = sb.alerts.firstMatch;
    if (!alert.exists) return;
    [self shot:@"system_alert"];
    for (NSString *t in @[@"許可しない", @"アプリにトラッキングしないように要求", @"キャンセル", @"今はしない", @"あとで"]) {
        XCUIElement *b = alert.buttons[t];
        if (b.exists) {
            [b tap];
            return;
        }
    }
    [[alert.buttons elementBoundByIndex:0] tap];
}

/// アプリの中のリンクで開く（ボタンで行けないときの予備）。呼び名が Xcode の版で変わっても組み立ては通るようにする
- (void)open:(NSString *)route {
    NSString *u = [[@"oshikinenbi://" stringByAppendingString:route] stringByAddingPercentEncodingWithAllowedCharacters:[NSCharacterSet URLQueryAllowedCharacterSet]];
    SEL sel = NSSelectorFromString(@"openURL:");
    if (![self.app respondsToSelector:sel]) return;
    ((void (*)(id, SEL, NSURL *))[self.app methodForSelector:sel])(self.app, sel, [NSURL URLWithString:u]);
    [self rest:1.5];
}

/// ホームの下のタブから開く
- (void)tab:(NSString *)label expect:(XCUIElement *)e link:(NSString *)route {
    XCUIElement *t = self.app.tabBars.buttons[label];
    if (!t.exists) t = [self named:label];
    if (t.exists) [self press:t];
    if (![self wait:e for:8]) [self open:route];
    [self need:e for:25 what:label];
}

/// ホームのボタンから開く
- (void)home:(NSString *)label expect:(XCUIElement *)e link:(NSString *)route {
    XCUIElement *b = [self button:@"label BEGINSWITH %@", label];
    if ([self scrollTo:b above:0.85]) [self press:b];
    if (![self wait:e for:10]) [self open:route];
    [self need:e for:25 what:label];
    [self rest:1];
}

- (void)closeLoginBonus:(NSTimeInterval)s {
    XCUIElement *b = [self named:@"とじる"];
    if ([self wait:b for:s]) {
        [self rest:2];
        [self press:b];
        [self rest:1.5];
    }
}

/// はじめの案内をとばし、ログインボーナスを閉じる
- (void)passGuide {
    XCUIElement *skip = [self named:@"スキップ"];
    XCUIElement *home = [self named:@"とばしてホームへ"];
    // 案内が出るか、ホームが4秒続けて見えるまで待つ（案内は、済んだあとは出ない）
    XCUIElement *banner = [self button:@"label BEGINSWITH %@", @"推しカードガチャ"];
    NSDate *until = [NSDate dateWithTimeIntervalSinceNow:75];
    for (int seen = 0; seen < 4 && !skip.exists && [until timeIntervalSinceNow] > 0;) {
        seen = banner.exists ? seen + 1 : 0;
        [self closeSystemAlert];
        [self rest:1];
    }
    if (skip.exists) {
        [self rest:2];
        for (int i = 0; i < 4 && !home.exists; i++) {
            if (skip.exists) [self press:skip];
            [self wait:home for:5];
        }
        [self need:home for:5 what:@"とばしてホームへ"];
        [self rest:1];
        [self press:home];
        [self rest:2];
    }
    [self closeLoginBonus:4];
}

/// ホームを下へ送り、探している物が見やすい高さに来るまで待つ
- (BOOL)scrollTo:(XCUIElement *)e above:(CGFloat)ratio {
    for (int i = 0; i < 9; i++) {
        if (e.exists) {
            CGRect f = e.frame;
            if (f.size.height > 0 && CGRectGetMaxY(f) < self.screen.height * ratio && CGRectGetMinY(f) > 90) return YES;
        }
        [self dragX:0.5 y:0.66 toX:0.5 y:0.42 speed:600];
        [self rest:0.9];
    }
    return e.exists;
}

#pragma mark - 見本のグッズ

- (XCUIElement *)starTile {
    return [self button:@"label BEGINSWITH %@ AND label ENDSWITH %@", kStar, @"個を直す"];
}

- (void)openGoodsList {
    XCUIElement *list = [self button:@"label ENDSWITH %@", @"一覧"];
    if (!list.exists) [self home:@"グッズ" expect:list link:@"goods"];
    [self press:list];
    [self rest:1];
}

/// 写真を選ぶ画面で、見本の絵の背景の色（ミント）がかたまっている所を探す
- (CGRect)findMint {
    UIImage *img = [[XCUIScreen mainScreen] screenshot].image;
    CGImageRef cg = img.CGImage;
    const size_t W = 200;
    const size_t H = W * CGImageGetHeight(cg) / CGImageGetWidth(cg);
    unsigned char *px = calloc(W * H * 4, 1);
    CGColorSpaceRef cs = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    CGContextRef ctx = CGBitmapContextCreate(px, W, H, 8, W * 4, cs, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
    CGContextDrawImage(ctx, CGRectMake(0, 0, W, H), cg);
    size_t x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0;
    for (size_t y = H / 12; y < H; y++) for (size_t x = 0; x < W; x++) {
        const unsigned char *p = px + (y * W + x) * 4;
        if (abs(p[0] - 126) < 20 && abs(p[1] - 224) < 20 && abs(p[2] - 200) < 20) {
            n++;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
        }
    }
    CGContextRelease(ctx);
    CGColorSpaceRelease(cs);
    free(px);
    if (n < 150) return CGRectNull;
    CGFloat k = self.screen.width / W;
    return CGRectMake(x0 * k, y0 * k, (x1 - x0 + 1) * k, (y1 - y0 + 1) * k);
}

- (void)ensureStar {
    [self openGoodsList];
    if ([self wait:self.starTile for:3]) return;
    [self open:[@"goods/edit?preset=" stringByAppendingString:kStar]];
    XCUIElement *pick = [self button:@"label ENDSWITH %@", @"写真から"];
    if (![self wait:pick for:8]) {
        // リンクで開けないときは「＋ 追加」から開き、名前を打つ
        XCUIElement *add = [self button:@"label CONTAINS %@", @"追加"];
        [self need:add for:5 what:@"＋ 追加"];
        [self press:add];
        [self need:pick for:8 what:@"写真から"];
    }
    XCUIElement *name = self.app.textFields.firstMatch;
    if (name.exists && ![[NSString stringWithFormat:@"%@", name.value] isEqualToString:kStar]) {
        [self press:name];
        [self rest:1];
        [name typeText:kStar];
        [self rest:1];
    }
    [self rest:1];
    [self press:pick];
    CGRect r = CGRectNull;
    for (int i = 0; i < 20 && CGRectIsNull(r); i++) {
        [self rest:1.5];
        r = [self findMint];
    }
    [self shot:@"setup_picker"];
    XCTAssertFalse(CGRectIsNull(r), @"写真を選ぶ画面に見本の絵がない");
    [self rest:1.5];
    r = [self findMint];
    [self tapRect:r];
    [self rest:3];
    [self shot:@"setup_picked"];
    XCUIElement *save = [self named:@"保存"];
    [self need:save for:10 what:@"保存"];
    [self scrollTo:save above:0.95];
    for (int i = 0; i < 20 && !save.isEnabled; i++) [self rest:0.5];
    [self press:save];
    [self rest:2.5];
    [self openGoodsList];
    [self shot:@"setup_list"];
    [self need:self.starTile for:8 what:@"登録した星形チャーム"];
}

/// 一覧の個数を1に戻してから始める（撮り直しのとき）
- (void)resetStar {
    XCUIElement *one = [self named:[kStar stringByAppendingString:@" 1個を直す"]];
    if ([self wait:one for:3]) return;
    [self press:self.starTile];
    XCUIElement *minus = [self named:@"減らす"];
    [self need:minus for:8 what:@"減らす"];
    [self rest:1];
    [self scrollTo:[self named:@"保存"] above:0.95];
    for (int i = 0; i < 4; i++) {
        [self press:minus];
        [self rest:0.4];
    }
    [self press:[self named:@"保存"]];
    [self rest:2];
    [self need:one for:6 what:@"×1 に戻した星形チャーム"];
}

#pragma mark - 場面

- (void)test00Setup {
    [self passGuide];
    [self ensureStar];
    [self shot:@"setup_done"];
}

/// 1. グッズの個数を ×1 から ×2 に
- (void)test01Star {
    [self passGuide];
    [self ensureStar];
    [self resetStar];
    [self rest:2];
    CGRect tile = self.starTile.frame;
    XCUIElement *plus = [self named:@"増やす"];
    XCUIElement *save = [self named:@"保存"];
    XCUIElement *two = [self named:[kStar stringByAppendingString:@" 2個を直す"]];
    [self mark:@"start"];
    [self rest:1.8];
    [[self x:CGRectGetMidX(tile) y:tile.origin.y + tile.size.height * 0.4] tap];
    [self mark:@"open"];
    [self rest:1.3];
    [self need:plus for:8 what:@"増やす"];
    CGFloat H = self.screen.height;
    CGFloat over = CGRectGetMaxY(save.frame) - H * 0.84;
    if (over > 0) {
        // ＋と保存がいっしょに見える所まで送る
        CGFloat d = MIN(0.45, (over + 12) / H);
        [self dragX:0.94 y:0.72 toX:0.94 y:0.72 - d speed:420];
        [self rest:0.5];
    }
    [self press:plus];
    [self mark:@"plus"];
    [self rest:1.5];
    [self shot:@"star_edit"];
    [self press:save];
    [self mark:@"save"];
    [self need:two for:8 what:@"×2"];
    [self mark:@"x2"];
    [self rest:2.5];
    [self shot:@"star_x2"];
    [self rest:0.8];
    [self mark:@"end"];
}

/// 設定のいちばん下のバージョンとビルド番号
- (void)test02BuildNumber {
    [self passGuide];
    [self tab:@"設定" expect:[self button:@"label CONTAINS %@", @"使い方を聞く"] link:@"settings"];
    [self rest:2];
    XCUIElement *ver = [[self.app.staticTexts matchingPredicate:[NSPredicate predicateWithFormat:@"label CONTAINS %@", @"推し日和 ver"]] firstMatch];
    for (int i = 0; i < 12; i++) {
        if (ver.exists && ver.frame.size.height > 0 && CGRectGetMaxY(ver.frame) < self.screen.height - 110) break;
        [self dragX:0.5 y:0.75 toX:0.5 y:0.3 speed:1500];
        [self rest:0.8];
    }
    [self shot:@"build_number"];
    XCTAssertTrue(ver.exists, @"ビルド番号の行がない");
    [self mark:[@"version " stringByAppendingString:ver.label]];
}

/// 2. 龍青の案内の確定ガチャ（1人1回）
- (void)test03Gacha {
    [self passGuide];
    XCUIElement *pull = [self button:@"label CONTAINS %@", @"のグッズを引く"];
    XCUIElement *card = [self button:@"label CONTAINS %@", @"案内のつづき"];
    if ([self scrollTo:card above:0.85]) [self press:card];
    if (![self wait:pull for:10]) {
        XCUIElement *ask = [self button:@"label CONTAINS %@", @"使い方を聞く"];
        [self tab:@"設定" expect:ask link:@"settings"];
        [self press:ask];
        XCUIElement *skip = [self named:@"スキップ"];
        [self need:skip for:8 what:@"スキップ"];
        [self rest:2];
        [self press:skip];
        XCUIElement *go = [self button:@"label CONTAINS %@", @"確定ガチャへ進む"];
        [self need:go for:8 what:@"SSR確定ガチャへ進む"];
        [self rest:1];
        [self press:go];
        [self need:pull for:10 what:@"グッズを引く"];
    }
    [self rest:4];
    CGRect r = pull.frame;
    [self mark:@"start"];
    [self rest:1.3];
    [self tapRect:r];
    [self mark:@"pull"];
    XCUIElement *ok = [self named:@"OK"];
    [self need:ok for:60 what:@"結果のOK"];
    [self mark:@"result"];
    [self rest:4.5];
    [self shot:@"gacha_result"];
    [self mark:@"end"];
    [self press:ok];
    [self rest:3];
    XCUIElement *home = [self named:@"ホームへ"];
    if ([self wait:home for:5]) [self press:home];
    [self rest:2];
}

/// 祭壇に飾る物をそろえる10回開封（はじめにもらえるチケット）。予備の動画にもする
- (void)test04Ten {
    [self passGuide];
    XCUIElement *ten = [self button:@"label BEGINSWITH %@", @"10回開封"];
    [self home:@"推しカードガチャ" expect:ten link:@"gacha"];
    XCTAssertTrue([ten.label containsString:@"🎫"], @"チケットがもうない");
    [self rest:4];
    CGRect r = ten.frame;
    [self mark:@"start"];
    [self rest:1.2];
    [self tapRect:r];
    [self mark:@"pull"];
    XCUIElement *ok = [self named:@"OK"];
    [self need:ok for:60 what:@"10回のOK"];
    XCUIElement *all = [self named:@"すべてめくる"];
    if ([self wait:all for:3]) [self press:all];
    [self mark:@"open all"];
    [self rest:7];
    [self shot:@"ten_result"];
    [self mark:@"end"];
    [self press:ok];
    [self rest:3];
}

/// 4. お祝い画像のテンプレートを選ぶ
- (void)test05Create {
    [self passGuide];
    [self home:@"画像を作る" expect:[self named:@"お祝い"] link:@"create?oshiId=ryusei"];
    [self rest:3];
    // 龍青にはじめから付いている見本の飾りは「お試し」なので、画面のボタンではずす
    XCUIElement *off = [self named:@"はずす"];
    if ([self wait:off for:2]) {
        [self press:off];
        [self rest:2];
    }
    XCTAssertFalse(off.exists, @"お試しの表示が残っている");
    NSArray<NSString *> *labels = @[@"💙龍青コラボ", @"カウントダウン", @"チェキ風", @"お祝い"];
    NSMutableArray<NSValue *> *at = [NSMutableArray array];
    for (NSString *l in labels) {
        XCUIElement *e = [self named:l];
        XCTAssertTrue(e.exists, @"テンプレートがない: %@", l);
        // 2段目は下が隠れていることがあるので、札の上のほうを押す
        CGRect f = e.frame;
        [at addObject:[NSValue valueWithCGPoint:CGPointMake(CGRectGetMidX(f), f.origin.y + 26)]];
    }
    [self mark:@"start"];
    [self rest:1.4];
    for (NSValue *v in at) {
        CGPoint p = v.CGPointValue;
        [[self x:p.x y:p.y] tap];
        [self rest:1.9];
    }
    [self rest:0.4];
    [self mark:@"end"];
    [self shot:@"create_end"];
}

/// 5. ホームの「あと○日」と着せ替え
- (void)test06Home {
    [self passGuide];
    XCUIElement *dress = [self named:@"きせかえ"];
    XCTAssertTrue([self scrollTo:dress above:0.80], @"きせかえのボタンがない");
    [self rest:2];
    CGRect r = dress.frame;
    [self mark:@"start"];
    [self rest:1.8];
    [self tapRect:r];
    XCUIElement *pastel = [self named:@"パステル"];
    [self need:pastel for:8 what:@"パステル"];
    [self rest:0.8];
    [self press:pastel];
    [self mark:@"pastel"];
    [self rest:1.1];
    XCUIElement *back = [self.app.navigationBars.buttons elementBoundByIndex:0];
    if (back.exists) [self press:back];
    else [[self x:30 y:84] tap];
    [self mark:@"back"];
    [self rest:1.4];
    for (int i = 0; i < 3; i++) {
        [[self x:self.screen.width * 0.5 y:self.screen.height * 0.3] pressForDuration:0.02 thenDragToCoordinate:[self x:self.screen.width * 0.5 y:self.screen.height * 0.78] withVelocity:2600 thenHoldForDuration:0];
        [self rest:0.25];
    }
    [self rest:2.2];
    [self mark:@"end"];
    [self shot:@"home_end"];
}

/// 3. 3Dのマイホームを回して眺める
- (void)test07Room {
    [self passGuide];
    XCUIElement *view = [self named:@"全画面で眺める"];
    [self tab:@"マイホーム" expect:view link:@"myhome"];
    [self rest:60];
    [self shot:@"room_before"];
    [self mark:@"start"];
    [self rest:1.2];
    [self press:view];
    [self need:[self named:@"もどる"] for:60 what:@"もどる"];
    [self mark:@"full"];
    [self rest:3];
    [self dragX:0.75 y:0.5 toX:0.25 y:0.5 speed:130];
    [self mark:@"turned"];
    [self dragX:0.25 y:0.5 toX:0.8 y:0.5 speed:130];
    [self rest:1.5];
    [self mark:@"end"];
    [self shot:@"room_end"];
}

/// マイ祭壇に飾って回す
- (void)test08Altar {
    [self passGuide];
    XCUIElement *start = [self named:@"飾りつける"];
    [self home:@"祭壇・痛バ" expect:start link:@"gacha/altar"];
    [self rest:60];
    [self shot:@"altar_before"];
    [self mark:@"start"];
    [self rest:1];
    [self press:start];
    XCUIElement *automatic = [self button:@"label CONTAINS %@", @"おまかせで飾り直す"];
    [self need:automatic for:60 what:@"おまかせ"];
    [self rest:0.6];
    [self press:automatic];
    [self mark:@"placed"];
    [self rest:2];
    [self press:[self named:@"完了"]];
    XCUIElement *view = [self named:@"全画面で眺める"];
    [self need:view for:6 what:@"眺める"];
    [self rest:0.8];
    [self press:view];
    [self mark:@"full"];
    [self rest:3];
    [self dragX:0.75 y:0.5 toX:0.25 y:0.5 speed:130];
    [self dragX:0.25 y:0.5 toX:0.8 y:0.5 speed:130];
    [self rest:1.5];
    [self mark:@"end"];
    [self shot:@"altar_end"];
}

/// 予備: 求・譲画像（3Dを使わない）
- (void)test09Trade {
    [self passGuide];
    [self ensureStar];
    XCUIElement *trade = [self button:@"label CONTAINS %@", @"求・譲画像"];
    [self need:trade for:8 what:@"求・譲画像"];
    [self press:trade];
    // 一覧のグッズ（…個を直す・削除）ではなく、譲る物の札「星形チャーム (1)」
    XCUIElement *give = [self button:@"label BEGINSWITH %@ AND NOT label CONTAINS %@ AND NOT label ENDSWITH %@", kStar, @"直す", @"削除"];
    [self need:give for:10 what:@"譲るグッズ"];
    [self rest:2];
    [self mark:@"start"];
    [self rest:1.5];
    [self press:give];
    [self rest:1.8];
    for (NSString *l in @[@"手渡し希望", @"同種優先"]) {
        XCUIElement *c = [self named:l];
        if (c.exists) {
            [self press:c];
            [self rest:1.4];
        }
    }
    [self rest:2];
    [self mark:@"end"];
    [self shot:@"trade_end"];
}

@end
