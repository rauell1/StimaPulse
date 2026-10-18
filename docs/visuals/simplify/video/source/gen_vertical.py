import os, sys
P = sys.argv[1]; os.makedirs(f'{P}/compositions', exist_ok=True)
LOGO = '<path d="M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24" stroke="#275D4A" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>'
WW, WH = 960, 660  # window
SPEED = [('Home', 360, 206), ('Assessment', 455, 297), ('Report', 380, 227), ('Proposal', 366, 213), ('Admin', 360, 206)]
scenes = [
 ('title', 2.5, None, None, None),
 ('report', 3.0, 'Next: the report puts results first.', (320, 110, 1100, 480), 'Report'),
 ('proposal', 3.0, 'Next: one main button to share.', (330, 100, 1100, 180), 'Proposal'),
 ('speed', 3.0, 'Pages load about 40% less code.', None, 'Speed'),
 ('end', 3.5, None, None, None),
]
CSS = '''@font-face { font-family: "Gelasio"; src: url("assets/fonts/gelasio-latin-600-normal.woff2") format("woff2"); font-weight: 600; }
@font-face { font-family: "Montserrat"; src: url("assets/fonts/montserrat-latin-500-normal.woff2") format("woff2"); font-weight: 500; }
@font-face { font-family: "Montserrat"; src: url("assets/fonts/montserrat-latin-700-normal.woff2") format("woff2"); font-weight: 700; }
#root { position: absolute; inset: 0; overflow: hidden; background: #f5f4ed; color: #13241f; font-family: "Montserrat", sans-serif; }
.stage { position: absolute; inset: 0; }
.card-stage { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; background: #13241f; color: #f5f4ed; padding: 0 90px; }
.mark { display: block; width: 160px; height: 160px; margin-bottom: 48px; background: #f5f4ed; border-radius: 36px; padding: 16px; }
.card-stage h1 { font-family: "Gelasio", serif; font-weight: 600; font-size: 104px; line-height: 1.05; letter-spacing: -0.02em; }
.card-stage .sub { margin-top: 36px; font-size: 44px; font-weight: 500; color: rgba(245,244,237,0.82); }
.top { position: absolute; left: 60px; top: 320px; display: flex; align-items: center; gap: 18px; }
.mini { display: block; width: 56px; height: 56px; }
.step { font-size: 34px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #275d4a; }
.window { position: absolute; left: 60px; top: 420px; width: 960px; height: 660px; overflow: hidden; border-radius: 24px; border: 3px solid #dce3de; background: #fff; }
.cam { position: absolute; left: 0; top: 0; width: 1440px; height: 900px; transform-origin: 0 0; }
.cam img { display: block; width: 1440px; height: 900px; }
.caption { position: absolute; left: 60px; right: 60px; top: 1180px; font-size: 64px; font-weight: 700; line-height: 1.15; text-align: center; color: #13241f; }
.tag { position: absolute; right: 60px; top: 310px; height: 52px; display: flex; align-items: center; padding: 0 22px; border-radius: 26px; background: #13241f; color: #d9f95f; font-size: 26px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; }
.speed { position: absolute; left: 60px; top: 430px; width: 960px; }
.row { height: 120px; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
.row .head { display: flex; justify-content: space-between; font-size: 34px; font-weight: 700; }
.row .head span span { color: #6b7a74; font-weight: 500; }
.row .track { position: relative; width: 960px; height: 40px; }
.row .was { position: absolute; left: 0; top: 0; height: 40px; border-radius: 10px; border: 3px dashed #9aa8a2; }
.row .now { position: absolute; left: 0; top: 0; height: 40px; border-radius: 10px; background: #275d4a; transform-origin: 0 50%; }
.bar { position: absolute; left: 470px; top: 1460px; width: 140px; height: 14px; border-radius: 7px; background: #d9f95f; }
'''
def cover(box, extra):
    x, y, w, h = box
    s = max(WH / 900, WW / (w + 60)) * extra
    cx, cy = x + w / 2, y + h / 2
    tx = min(0, max(WW - 1440 * s, WW / 2 - cx * s)); ty = min(0, max(WH - 900 * s, WH / 2 - cy * s))
    return round(s, 3), round(tx, 1), round(ty, 1)
hosts, t_abs = [], 0.0
for i, (key, d, cap, box, label) in enumerate(scenes):
    sid = f'v{i}'
    if key in ('title', 'end'):
        h1 = 'A simpler StimaPulse' if key == 'title' else 'stimapulse.com'
        sub = 'Plain words and the answer first.' if key == 'title' else 'Screens from 17 Oct, before the changes.'
        markup = f'<div class="stage card-stage" id="{sid}-stage"><svg class="mark" id="{sid}-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg><h1 id="{sid}-h1">{h1}</h1><p class="sub" id="{sid}-sub">{sub}</p></div>'
        tw = [f'tl.fromTo("#{sid}-mark", {{opacity:0, y:30}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, 0.1);',
              f'tl.fromTo("#{sid}-h1", {{opacity:0, y:30}}, {{opacity:1, y:0, duration:0.7, ease:"power3.out"}}, 0.3);',
              f'tl.fromTo("#{sid}-sub", {{opacity:0, y:20}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, 0.6);']
        if key == 'title': tw.append(f'tl.to("#{sid}-stage", {{opacity:0, duration:0.3}}, {d - 0.3});')
    elif key == 'speed':
        rows, bt = [], []
        for j, (name, was, now) in enumerate(SPEED):
            ww = round(960 * was / 455); nw = round(960 * now / 455)
            rows.append(f'<div class="row"><div class="head"><span>{name}</span><span>{now} KB <span>was {was}</span></span></div><div class="track"><div class="was" style="width:{ww}px"></div><div class="now" id="{sid}-bar{j}" style="width:{ww}px"></div></div></div>')
            bt.append(f'tl.fromTo("#{sid}-bar{j}", {{scaleX:1}}, {{scaleX:{round(nw / ww, 4)}, duration:0.9, ease:"power3.inOut"}}, {round(0.4 + j * 0.15, 2)});')
        markup = f'<div class="stage" id="{sid}-stage"><div class="top"><svg class="mini" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg><span class="step">{label}</span></div><p class="tag">After</p><div class="speed">{"".join(rows)}</div><p class="caption" id="{sid}-cap">{cap}</p><div class="bar"></div></div>'
        tw = [f'tl.fromTo("#{sid}-stage", {{opacity:0}}, {{opacity:1, duration:0.3}}, 0);',
              f'tl.fromTo("#{sid}-cap", {{opacity:0, y:24}}, {{opacity:1, y:0, duration:0.45, ease:"power3.out"}}, 0.2);',
              f'tl.to("#{sid}-stage", {{opacity:0, duration:0.25}}, {d - 0.25});'] + bt
    else:
        s0, x0, y0 = cover(box, 1.0); s1, x1, y1 = cover(box, 1.08)
        markup = f'<div class="stage" id="{sid}-stage"><div class="top"><svg class="mini" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg><span class="step">{label}</span></div><p class="tag">Before, 17 Oct</p><div class="window" data-layout-allow-overflow><div class="cam" id="{sid}-cam"><img src="assets/shots/{key}.jpg" alt="{label} screen before the changes" width="1440" height="900"></div></div><p class="caption" id="{sid}-cap">{cap}</p><div class="bar"></div></div>'
        tw = [f'tl.fromTo("#{sid}-stage", {{opacity:0}}, {{opacity:1, duration:0.3}}, 0);',
              f'tl.fromTo("#{sid}-cam", {{scale:{s0}, x:{x0}, y:{y0}}}, {{scale:{s1}, x:{x1}, y:{y1}, duration:{d - 0.4}, ease:"power1.inOut"}}, 0.1);',
              f'tl.fromTo("#{sid}-cap", {{opacity:0, y:24}}, {{opacity:1, y:0, duration:0.45, ease:"power3.out"}}, 0.2);',
              f'tl.to("#{sid}-stage", {{opacity:0, duration:0.25}}, {d - 0.25});']
    body = '\n        '.join(tw)
    open(f'{P}/compositions/{sid}.html', 'w').write(f'''<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /></head>
  <body>
    <template>
      <style>
{CSS}      </style>
      <div id="root" data-composition-id="{sid}" data-width="1080" data-height="1920" data-duration="{d}">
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
    hosts.append(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{t_abs}" data-duration="{d}" data-track-index="1" data-width="1080" data-height="1920"></div>')
    t_abs = round(t_abs + d, 2)
open(f'{P}/index.html', 'w').write(f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <title>A simpler StimaPulse (vertical)</title>
    <script src="assets/vendor/gsap.min.js"></script>
    <style>
      html, body {{ width: 1080px; height: 1920px; overflow: hidden; background: #f5f4ed; margin: 0; }}
      #root {{ position: relative; width: 100%; height: 100%; overflow: hidden; background: #f5f4ed; }}
      [data-composition-id="main"] > div[data-composition-src] {{ position: absolute; inset: 0; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-width="1080" data-height="1920" data-duration="{t_abs}">
{chr(10).join(hosts)}
    </div>
    <script>
      window.__timelines["main"] = gsap.timeline({{ paused: true }});
    </script>
  </body>
</html>
''')
print('duration', t_abs)
