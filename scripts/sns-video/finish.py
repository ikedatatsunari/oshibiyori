#!/usr/bin/env python3
"""録画を切って、縦9:16（1080×1920）・無音の MP4 にする。引きのばしはしない。

  python3 finish.py in.mov out.mp4 --start 12.3 --end 22.5 [--mode crop|fit] [--top 62] [--fps 60]

crop: 横幅いっぱいに合わせ、上下のはみ出す分を切る（--top は上から切る量。画面の点の単位）
fit : 画面を全部入れ、左右の余りは --bg の色で埋める（上や下に大事な物があるとき）
"""
import argparse, json, subprocess

a = argparse.ArgumentParser()
a.add_argument('src'); a.add_argument('dst')
a.add_argument('--start', type=float, required=True); a.add_argument('--end', type=float, required=True)
a.add_argument('--mode', choices=['crop', 'fit'], default='crop')
a.add_argument('--top', type=float, default=62); a.add_argument('--points', type=float, default=402, help='画面の幅（点）')
a.add_argument('--bg', default='FFF7FB'); a.add_argument('--fps', type=int, default=60)
o = a.parse_args()
st = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', o.src]))['streams'][0]
W, H = st['width'], st['height']
# 録画は画面が変わったときだけコマが増えるので、先にコマの間隔をそろえてから切る
v = f'fps={o.fps},trim=start={o.start}:end={o.end},setpts=PTS-STARTPTS,'
if o.mode == 'crop' and H * 1080 / W >= 1920:
    h = round(H * 1080 / W / 2) * 2
    y = max(0, min(h - 1920, round(o.top * 1080 / o.points)))
    v += f'scale=1080:{h}:flags=lanczos,crop=1080:1920:0:{y}'
else:
    k = min(1080 / W, 1920 / H)
    w, h = round(W * k / 2) * 2, round(H * k / 2) * 2
    v += f'scale={w}:{h}:flags=lanczos,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x{o.bg}'
v += ',setsar=1,format=yuv420p'
subprocess.check_call(['ffmpeg', '-v', 'error', '-y', '-i', o.src, '-vf', v, '-an', '-map_metadata', '-1', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
                       '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', o.dst])
print(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_name,codec_type,width,height,sample_aspect_ratio,avg_frame_rate,nb_frames:format=duration,size', '-of', 'compact', o.dst], text=True))
