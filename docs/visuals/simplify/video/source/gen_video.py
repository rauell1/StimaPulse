"""Generate the 16:9 simplification video compositions.

Usage: python3 gen_video.py new-stimapulse

Screens are the 17 Oct production baseline (before the changes), labelled as
such. The new structure is shown with the after diagrams. Speed figures come
from docs/visuals/simplify/d/bundles-after.json.
"""
import os, sys
P = sys.argv[1]
LOGO = '<path d="M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24" stroke="#275D4A" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>'
SPEED = [('Home', 360, 206), ('Assessment', 455, 297), ('Report', 380, 227), ('Proposal', 366, 213), ('Admin', 360, 206)]
# (key, duration, kind, caption, zoom box on a 1440x900 screen, label)
scenes = [
 ('title', 4.0, 'title', None, None, None),
 ('journey-after', 6.5, 'diagram', 'Fewer hard stops between your bill and a proposal.', None, 'The new journey'),
 ('home', 5.5, 'shot', 'Changing: the cookie panel becomes a slim bottom bar.', (880, 560, 560, 340), 'Home'),
 ('project-option', 5.5, 'shot', 'Changing: Results opens your report in one click.', (310, 240, 1110, 160), 'Project'),
 ('new-assessment', 6.0, 'shot', 'Changing: plain step names and a list of missing answers.', (310, 160, 1110, 300), 'Assessment'),
 ('report', 6.0, 'shot', 'Changing: "Your system report" puts results first.', (320, 110, 1100, 480), 'Report'),
 ('proposal', 6.0, 'shot', 'Changing: one main button; Word and PDF under More.', (330, 100, 1100, 180), 'Proposal'),
 ('speed', 5.5, 'speed', 'Pages load about 40% less code.', None, 'Speed'),
 ('admin-map', 6.0, 'diagram', 'Admin pages grouped by task, with a check before risky steps.', None, 'Admin'),
 ('end', 4.5, 'end', None, None, None),
]
total = round(sum(s[1] for s in scenes), 2)
SCENE_CSS = '''      @font-face { font-family: "Gelasio"; src: url("assets/fonts/gelasio-latin-400-normal.woff2") format("woff2"); font-weight: 400; }
      @font-face { font-family: "Gelasio"; src: url("assets/fonts/gelasio-latin-600-normal.woff2") format("woff2"); font-weight: 600; }
      @font-face { font-family: "Montserrat"; src: url("assets/fonts/montserrat-latin-500-normal.woff2") format("woff2"); font-weight: 500; }
      @font-face { font-family: "Montserrat"; src: url("assets/fonts/montserrat-latin-700-normal.woff2") format("woff2"); font-weight: 700; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      #root { position: absolute; inset: 0; width: 100%; height: 100%; overflow: hidden; background: #f5f4ed; color: #13241f; font-family: "Montserrat", sans-serif; }
      .stage { position: absolute; inset: 0; }
      .card-stage { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: #13241f; color: #f5f4ed; }
      .card-stage .mark { display: block; width: 132px; height: 132px; margin-bottom: 40px; background: #f5f4ed; border-radius: 30px; padding: 14px; }
      .card-stage h1 { font-family: "Gelasio", serif; font-weight: 600; font-size: 92px; line-height: 1.05; letter-spacing: -0.02em; max-width: 1400px; }
      .card-stage .sub { margin-top: 28px; font-size: 34px; font-weight: 500; color: rgba(245,244,237,0.82); max-width: 1300px; }
      .card-stage .fine { margin-top: 56px; font-size: 22px; font-weight: 500; color: rgba(245,244,237,0.62); max-width: 1300px; }
      .eyebrow { display: flex; align-items: center; gap: 14px; font-size: 24px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: #d9f95f; margin-bottom: 28px; }
      .dot { display: inline-block; width: 16px; height: 16px; border-radius: 50%; background: #d9f95f; flex: none; }
      .topbar { position: absolute; left: 240px; top: 28px; height: 44px; display: flex; align-items: center; gap: 14px; }
      .mini { display: block; width: 40px; height: 40px; }
      .step { font-size: 24px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #275d4a; }
      .tag { position: absolute; right: 240px; top: 30px; height: 40px; display: flex; align-items: center; padding: 0 18px; border-radius: 20px; background: #13241f; color: #d9f95f; font-size: 20px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
      .window { position: absolute; left: 240px; top: 86px; width: 1440px; height: 834px; overflow: hidden; border-radius: 16px; border: 2px solid #dce3de; background: #ffffff; }
      .cam { position: absolute; left: 0; top: 0; width: 1440px; height: 900px; transform-origin: 0 0; }
      .cam img { display: block; width: 1440px; height: 900px; }
      .wide .topbar { left: 40px; } .wide .tag { right: 40px; }
      .dwin { position: absolute; left: 40px; top: 86px; width: 1840px; height: 834px; overflow: hidden; border-radius: 16px; border: 2px solid #dce3de; background: #f5f4ed; }
      .dcam { position: absolute; left: 0; top: 0; width: 1836px; height: 830px; }
      .dcam img { display: block; width: 1836px; height: 830px; object-fit: contain; }
      .caption { position: absolute; left: 240px; right: 240px; top: 948px; display: flex; align-items: center; justify-content: center; gap: 18px; font-size: 42px; font-weight: 700; color: #13241f; text-align: center; }
      .caption .dot { width: 18px; height: 18px; background: #275d4a; box-shadow: 0 0 0 6px #d9f95f; }
      .speed { position: absolute; left: 240px; top: 110px; width: 1440px; }
      .speed h2 { font-family: "Gelasio", serif; font-weight: 600; font-size: 72px; letter-spacing: -0.02em; margin-bottom: 18px; }
      .speed .note { font-size: 24px; font-weight: 500; color: #4a5a54; margin-bottom: 48px; }
      .row { position: relative; height: 104px; display: flex; align-items: center; }
      .row .name { width: 260px; font-size: 30px; font-weight: 700; }
      .row .track { position: relative; width: 900px; height: 44px; }
      .row .was { position: absolute; left: 0; top: 0; height: 44px; border-radius: 10px; border: 2px dashed #9aa8a2; }
      .row .now { position: absolute; left: 0; top: 0; height: 44px; border-radius: 10px; background: #275d4a; transform-origin: 0 50%; }
      .row .fig { margin-left: 36px; font-size: 30px; font-weight: 700; white-space: nowrap; }
      .row .fig span { color: #6b7a74; font-weight: 500; }
'''


def write_scene(sid, d, markup, tweens):
    body = '\n        '.join(tweens)
    open(f'{P}/compositions/{sid}.html', 'w').write(f'''<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /></head>
  <body>
    <template>
      <style>
{SCENE_CSS}      </style>
<div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080" data-duration="{d}">
{markup}
</div>
      <script>
        const tl = gsap.timeline({{ paused: true }});
        {body}
        window.__timelines["{sid}"] = tl;
      </script>
    </template>
  </body>
</html>
''')


W, H = 1440, 900


def zoom(box):
    x, y, w, h = box
    s = min(W / w, H / h, 1.9) * 0.92
    s = max(s, 1.08)
    cx, cy = x + w / 2, y + h / 2
    tx = min(0, max(W - W * s, W / 2 - cx * s)); ty = min(0, max(834 - H * s, 834 / 2 - cy * s))
    return round(s, 3), round(tx, 1), round(ty, 1)


def topbar(sid, label):
    return f'<div class="topbar"><svg class="mini" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg><span class="step" id="{sid}-label">{label}</span></div>'


def frame_tweens(sid, t, d):
    return [f'tl.fromTo("#{sid}-stage", {{opacity:0}}, {{opacity:1, duration:0.45, ease:"power1.out"}}, {t});',
            f'tl.fromTo("#{sid}-cap", {{opacity:0, y:18}}, {{opacity:1, y:0, duration:0.55, ease:"power3.out"}}, {t + 0.35});',
            f'tl.to("#{sid}-stage", {{opacity:0, duration:0.35, ease:"power1.in"}}, {round(t + d - 0.35, 2)});']


os.makedirs(f'{P}/compositions', exist_ok=True)
hosts, t_abs = [], 0.0
for i, (key, d, kind, cap, box, label) in enumerate(scenes):
    sid = f's{i}'; t = 0.0
    if kind == 'title':
        markup = f'''  <div class="stage card-stage" id="{sid}-stage">
    <svg class="mark" id="{sid}-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg>
    <p class="eyebrow" id="{sid}-eyebrow"><span class="dot"></span>Simplification review</p>
    <h1 id="{sid}-h1">A simpler StimaPulse</h1>
    <p class="sub" id="{sid}-sub">Plain words, fewer steps, and the answer first.</p>
  </div>'''
        tweens = [f'tl.fromTo("#{sid}-mark", {{opacity:0, y:24}}, {{opacity:1, y:0, duration:0.7, ease:"power3.out"}}, 0.2);',
                  f'tl.fromTo("#{sid}-eyebrow", {{opacity:0, y:16}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, 0.45);',
                  f'tl.fromTo("#{sid}-h1", {{opacity:0, y:28}}, {{opacity:1, y:0, duration:0.8, ease:"power3.out"}}, 0.6);',
                  f'tl.fromTo("#{sid}-sub", {{opacity:0, y:16}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, 1.0);',
                  f'tl.to("#{sid}-stage", {{opacity:0, duration:0.35, ease:"power1.in"}}, {d - 0.35});']
    elif kind == 'end':
        markup = f'''  <div class="stage card-stage" id="{sid}-stage">
    <svg class="mark" id="{sid}-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg>
    <h1 id="{sid}-h1">stimapulse.com</h1>
    <p class="sub" id="{sid}-sub">Plan solar, storage and EV charging with clear estimates.</p>
    <p class="fine" id="{sid}-fine">Screens shown are from 17 Oct 2026, before the changes. The changes are in review.</p>
  </div>'''
        tweens = [f'tl.fromTo("#{sid}-stage", {{opacity:0}}, {{opacity:1, duration:0.5, ease:"power1.out"}}, 0);',
                  f'tl.fromTo("#{sid}-mark", {{scale:0.85}}, {{scale:1, duration:0.8, ease:"power3.out"}}, 0);',
                  f'tl.fromTo("#{sid}-h1", {{opacity:0, y:24}}, {{opacity:1, y:0, duration:0.7, ease:"power3.out"}}, 0.3);',
                  f'tl.fromTo("#{sid}-sub", {{opacity:0, y:16}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, 0.6);',
                  f'tl.fromTo("#{sid}-fine", {{opacity:0}}, {{opacity:1, duration:0.6}}, 1.0);']
    elif kind == 'shot':
        s, tx, ty = zoom(box)
        markup = f'''  <div class="stage" id="{sid}-stage">
    {topbar(sid, label)}
    <p class="tag">Before, 17 Oct</p>
    <div class="window" data-layout-allow-overflow><div class="cam" id="{sid}-cam"><img src="assets/shots/{key}.jpg" alt="{label} screen before the changes" width="1440" height="900"></div></div>
    <p class="caption" id="{sid}-cap"><span class="dot"></span>{cap}</p>
  </div>'''
        tweens = frame_tweens(sid, t, d) + [
            f'tl.fromTo("#{sid}-cam", {{scale:1, x:0, y:0}}, {{scale:{s}, x:{tx}, y:{ty}, duration:{round(d - 1.9, 2)}, ease:"power2.inOut"}}, 0.9);']
    elif kind == 'diagram':
        origin, zs = ('50% 40%', 1.12) if key == 'journey-after' else ('50% 0%', 1.12)
        markup = f'''  <div class="stage wide" id="{sid}-stage">
    {topbar(sid, label)}
    <p class="tag">After</p>
    <div class="dwin" data-layout-allow-overflow><div class="dcam" id="{sid}-cam" style="transform-origin: {origin}"><img src="assets/shots/{key}.png" alt="{label} diagram"></div></div>
    <p class="caption" id="{sid}-cap"><span class="dot"></span>{cap}</p>
  </div>'''
        tweens = frame_tweens(sid, t, d) + [
            f'tl.fromTo("#{sid}-cam", {{scale:1}}, {{scale:{zs}, duration:{round(d - 0.6, 2)}, ease:"power1.inOut"}}, 0.2);']
    else:  # speed
        rows, tw = [], []
        for j, (name, was, now) in enumerate(SPEED):
            ww = round(900 * was / 455); nw = round(900 * now / 455)
            rows.append(f'<div class="row"><span class="name">{name}</span><div class="track"><div class="was" style="width:{ww}px"></div><div class="now" id="{sid}-bar{j}" style="width:{ww}px"></div></div><span class="fig">{now} KB <span>was {was}</span></span></div>')
            tw.append(f'tl.fromTo("#{sid}-bar{j}", {{scaleX:1}}, {{scaleX:{round(nw / ww, 4)}, duration:1.1, ease:"power3.inOut"}}, {round(1.0 + j * 0.25, 2)});')
        markup = f'''  <div class="stage" id="{sid}-stage">
    {topbar(sid, label)}
    <p class="tag">After</p>
    <div class="speed">
      <h2>{cap}</h2>
      <p class="note">JavaScript sent on first load, compressed, from a production build.</p>
      {"".join(rows)}
    </div>
    <p class="caption" id="{sid}-cap"><span class="dot"></span>Report numbers stay the same; a snapshot test checks them.</p>
  </div>'''
        tweens = frame_tweens(sid, t, d) + tw
    write_scene(sid, d, markup, tweens)
    hosts.append(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{t_abs}" data-duration="{d}" data-track-index="1" data-width="1920" data-height="1080"></div>')
    t_abs = round(t_abs + d, 2)
open(f'{P}/index.html', 'w').write(f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>A simpler StimaPulse</title>
    <script src="assets/vendor/gsap.min.js"></script>
    <style>
      html, body {{ width: 1920px; height: 1080px; overflow: hidden; background: #f5f4ed; margin: 0; }}
      #root {{ position: relative; width: 100%; height: 100%; overflow: hidden; background: #f5f4ed; }}
      [data-composition-id="main"] > div[data-composition-src] {{ position: absolute; inset: 0; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-width="1920" data-height="1080" data-duration="{total}">
{chr(10).join(hosts)}
    </div>
    <script>
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
''')
print('duration', total)
