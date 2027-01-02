#!/usr/bin/env python3
"""iOSシミュレータで台本（uitest）を動かし、場面ごとに録画する。Mac の上で動かす。

  python3 record.py --app path/to/app.app --out out

・場面が1つ止まっても次へ進む。録画の生データと画面は、止まった場面の分も out に残る
・機種は2つ: 17pro（きれいに見せる本命）→ se（はじめから9:16。描く量が少なく、3Dがなめらかになりやすい予備）
"""
import argparse, json, os, re, shutil, signal, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
BUNDLE = 'jp.oshikinenbi.app'
# (テスト, 録画するか, 何回まで)。確定ガチャと10回開封は、引き直しにならないよう1回だけ
SCENES = [
    ('test00Setup', False, 2), ('test01Star', True, 3), ('test02BuildNumber', False, 2),
    ('test05Create', True, 2), ('test06Home', True, 2), ('test09Trade', True, 2),
    ('test03Gacha', True, 1), ('test04Ten', True, 1), ('test07Room', True, 1), ('test08Altar', True, 1),
]
DEVICES = {'17pro': ['iPhone 17 Pro', 'iPhone 17'], 'se': ['iPhone SE (3rd generation)', 'iPhone 17e']}
T0 = time.time()


def log(*a):
    print(f'[{time.time() - T0:6.0f}s]', *a, flush=True)


def sh(*cmd, timeout=180, check=True, env=None):
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=env)
    if check and r.returncode:
        raise RuntimeError(f"{' '.join(cmd)}: {(r.stderr or r.stdout)[-800:]}")
    return r.stdout


def simctl(*a, **k):
    return sh('xcrun', 'simctl', *a, **k)


def soft(*a, **k):
    """できなくても録画は続けられる用意"""
    try:
        return simctl(*a, **k)
    except Exception as e:
        log('とばした:', a[:3], str(e)[:200])
        return ''


def newest_runtime():
    rs = [r for r in json.loads(simctl('list', 'runtimes', '-j'))['runtimes'] if r.get('isAvailable') and 'iOS' in r['identifier']]
    return max(rs, key=lambda r: [int(x) for x in re.findall(r'\d+', r['version'])])


def make_device(key):
    rt = newest_runtime()
    types = {t['name']: t['identifier'] for t in json.loads(simctl('list', 'devicetypes', '-j'))['devicetypes']}
    for name in DEVICES[key]:
        if name not in types:
            continue
        try:
            return simctl('create', f'sns-{key}', types[name], rt['identifier']).strip(), name, rt['version']
        except RuntimeError as e:
            log(name, 'は作れない', str(e)[:200])
    raise RuntimeError('シミュレータを作れない')


def boot(udid):
    soft('boot', udid)
    simctl('bootstatus', udid, '-b', timeout=600)


def prepare(udid, app):
    boot(udid)
    for args in (['AppleLanguages', '-array', 'ja-JP'], ['AppleLocale', '-string', 'ja_JP'], ['AppleKeyboards', '-array', 'en_US@sw=QWERTY;hw=Automatic']):
        soft('spawn', udid, 'defaults', 'write', 'NSGlobalDomain', *args)
    # 言葉の設定は、起動し直してから効く
    soft('shutdown', udid)
    boot(udid)
    soft('ui', udid, 'appearance', 'light')
    soft('status_bar', udid, 'override', '--time', '9:41', '--dataNetwork', 'wifi', '--wifiMode', 'active', '--wifiBars', '3', '--cellularMode', 'active', '--cellularBars', '4', '--batteryState', 'charged', '--batteryLevel', '100')
    simctl('addmedia', udid, os.path.join(HERE, 'star-charm.png'))
    simctl('install', udid, app, timeout=600)
    # 起動した直後は、シミュレータの中の片付けで重い。落ち着くまで待つ
    time.sleep(float(os.environ.get('SNS_SETTLE', '75')))


class Recorder:
    def __init__(self, udid, path):
        self.path = path
        self.log = open(path + '.log', 'w')
        self.p = subprocess.Popen(
            ['xcrun', 'simctl', 'io', udid, 'recordVideo', '--codec', 'h264', '--force', path], stdout=self.log, stderr=subprocess.STDOUT,
            preexec_fn=lambda: signal.signal(signal.SIGINT, signal.SIG_DFL))
        self.started = None
        for _ in range(60):
            time.sleep(0.25)
            if 'Recording started' in open(path + '.log').read():
                self.started = time.time()
                break

    def stop(self):
        if self.p.poll() is None:
            self.p.send_signal(signal.SIGINT)
            try:
                self.p.wait(60)
            except subprocess.TimeoutExpired:
                self.p.kill()
        self.log.close()
        return os.path.exists(self.path) and os.path.getsize(self.path) > 50_000


def run_test(udid, test, out, derived, limit):
    env = {**os.environ, 'TEST_RUNNER_SNS_OUT': out}
    cmd = ['xcodebuild', 'test-without-building', '-project', os.path.join(HERE, 'uitest', 'SNS.xcodeproj'), '-scheme', 'SNS',
           '-destination', f'platform=iOS Simulator,id={udid}', '-derivedDataPath', derived, '-parallel-testing-enabled', 'NO',
           '-only-testing:SNSUITests/SNSUITests/' + test]
    with open(os.path.join(out, f'{test}.xcodebuild.log'), 'a') as f:
        p = subprocess.Popen(cmd, stdout=f, stderr=subprocess.STDOUT, env=env)
        try:
            return p.wait(limit) == 0
        except subprocess.TimeoutExpired:
            p.send_signal(signal.SIGINT)
            try:
                p.wait(30)
            except subprocess.TimeoutExpired:
                p.kill()
            return False


def marks(out, test, since):
    try:
        rows = [l.rstrip('\n').split(' ', 2) for l in open(os.path.join(out, 'marks.txt'), encoding='utf8')]
    except FileNotFoundError:
        # ファイルに書けなかったときは、テストの記録から拾う
        txt = open(os.path.join(out, f'{test}.xcodebuild.log'), encoding='utf8', errors='replace').read()
        rows = [list(m) for m in re.findall(r'SNSMARK ([\d.]+) (\S+) ([^\n]*)', txt)]
    return [{'t': float(r[0]), 'what': r[2]} for r in rows if len(r) == 3 and r[1] == test and float(r[0]) >= since]


def main():
    a = argparse.ArgumentParser()
    a.add_argument('--app', required=True)
    a.add_argument('--out', required=True)
    a.add_argument('--derived', required=True)
    a.add_argument('--devices', default='17pro,se')
    a.add_argument('--minutes', type=float, default=75, help='これを過ぎたら新しい場面を始めない')
    o = a.parse_args()
    root = os.path.abspath(o.out)
    os.makedirs(root, exist_ok=True)
    info = {'runs': []}
    save = lambda: json.dump(info, open(os.path.join(root, 'info.json'), 'w'), ensure_ascii=False, indent=1)
    late = lambda: time.time() - T0 > o.minutes * 60
    good = 0
    for key in o.devices.split(','):
        if late():
            break
        out = os.path.join(root, key)
        os.makedirs(out, exist_ok=True)
        udid = None
        try:
            udid, name, ios = make_device(key)
            log(key, name, 'iOS', ios)
            prepare(udid, os.path.abspath(o.app))
            for test, film, tries in SCENES:
                for n in range(1, tries + 1):
                    if late():
                        log('時間切れ', test)
                        break
                    since = time.time()
                    video = os.path.join(out, f'{test}_{n}.mov')
                    rec = Recorder(udid, video) if film else None
                    try:
                        ok = run_test(udid, test, out, o.derived, 420)
                    finally:
                        has = rec.stop() if rec else None
                    row = {'device': key, 'name': name, 'ios': ios, 'scene': test, 'try': n, 'ok': ok, 'video': os.path.basename(video) if has else None,
                           'video_start': rec.started if rec else None, 'marks': marks(out, test, since), 'seconds': round(time.time() - since)}
                    info['runs'].append(row)
                    save()
                    log(key, test, n, 'OK' if ok else '止まった', '録画あり' if has else '', [m['what'] for m in row['marks']])
                    good += bool(ok)
                    if ok:
                        break
                    if film and not has:
                        simctl('bootstatus', udid, '-b', timeout=300, check=False)
        except Exception as e:
            log(key, '途中で止まった', repr(e)[:800])
            info.setdefault('errors', []).append(f'{key}: {e!r}'[:1000])
            save()
        finally:
            if udid:
                soft('shutdown', udid)
            # 撮れた分は、機種ごとにすぐ外へ置く（あとの段で止まっても失わない）
            try:
                print(sh('bash', os.path.join(HERE, 'save.sh'), out, key, timeout=600)[-300:], flush=True)
            except Exception as e:
                log('置けなかった', repr(e)[:500])
    crash = os.path.expanduser('~/Library/Logs/DiagnosticReports')
    if os.path.isdir(crash):
        for f in os.listdir(crash):
            if f.endswith('.ips') and os.path.getmtime(os.path.join(crash, f)) > T0:
                os.makedirs(os.path.join(root, 'crash'), exist_ok=True)
                shutil.copy(os.path.join(crash, f), os.path.join(root, 'crash'))
    save()
    log('撮れた場面', good)
    sys.exit(0 if good else 1)


if __name__ == '__main__':
    main()
