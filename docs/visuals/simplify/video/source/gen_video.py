import json, sys
P = sys.argv[1]
LOGO = '<path d="M74 18H43C15 18 14 53 35 53L44 42L69 61C89 77 73 82 60 82H24" stroke="#275D4A" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>'
scenes = [
 ('title', 4.0, None, None, None),
 ('signin', 5.5, 'Sign in with your email and password.', (90, 200, 450, 480), 'Sign in'),
 ('home', 5.5, 'Home shows your project and the next step.', (310, 190, 1110, 150), 'Home'),
 ('create', 6.0, 'Create a project: name it, then choose what it includes.', (0, 0, 760, 605), 'New project'),
 ('power', 6.0, 'Step 1: your electricity price and daily use.', (330, 60, 1080, 270), 'Step 1 of 3'),
 ('system', 6.0, 'Step 2: StimaPulse suggests a system for you.', (330, 90, 1080, 210), 'Step 2 of 3'),
 ('review', 6.0, 'Step 3: check the estimate before you save.', (320, 180, 1110, 190), 'Step 3 of 3'),
 ('calculate', 6.0, 'Say where your price came from, then Calculate my system.', (320, 600, 520, 260), 'Calculate'),
 ('calculating', 5.0, 'Calculating takes about two minutes. You can leave the page.', (300, 80, 900, 260), 'Calculating'),
 ('results', 6.5, 'Results lead with cost, yearly savings and payback.', (340, 180, 1060, 190), 'Results'),
 ('proposal', 6.0, 'Open a proposal that is ready to share.', (330, 330, 1070, 500), 'Proposal'),
 ('quotes', 5.5, 'Then ask suppliers to quote, on the Pro plan.', (300, 380, 1100, 340), 'Quotes and costs'),
 ('end', 4.5, None, None, None),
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
      .card-stage .sub { margin-top: 28px; font-size: 34px; font-weight: 500; color: rgba(245,244,237,0.82); }
      .card-stage .fine { margin-top: 56px; font-size: 22px; font-weight: 500; color: rgba(245,244,237,0.62); }
      .eyebrow { display: flex; align-items: center; gap: 14px; font-size: 24px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: #d9f95f; margin-bottom: 28px; }
      .dot { display: inline-block; width: 16px; height: 16px; border-radius: 50%; background: #d9f95f; flex: none; }
      .topbar { position: absolute; left: 240px; top: 28px; height: 44px; display: flex; align-items: center; gap: 14px; }
      .mini { display: block; width: 40px; height: 40px; }
      .step { font-size: 24px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #275d4a; }
      .window { position: absolute; left: 240px; top: 86px; width: 1440px; height: 834px; overflow: hidden; border-radius: 16px; border: 2px solid #dce3de; background: #ffffff; }
      .cam { position: absolute; left: 0; top: 0; width: 1440px; height: 900px; transform-origin: 0 0; }
      .cam img { display: block; width: 1440px; height: 900px; }
      .caption { position: absolute; left: 240px; right: 240px; top: 948px; display: flex; align-items: center; justify-content: center; gap: 18px; font-size: 42px; font-weight: 700; color: #13241f; text-align: center; }
      .caption .dot { width: 18px; height: 18px; background: #275d4a; box-shadow: 0 0 0 6px #d9f95f; }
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
{markup}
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
    tx = min(0, max(W - W * s, W / 2 - cx * s)); ty = min(0, max(H - H * s, H / 2 - cy * s))
    return round(s, 3), round(tx, 1), round(ty, 1)
import os
os.makedirs(f'{P}/compositions', exist_ok=True)
hosts, t_abs = [], 0.0
for i, (key, d, cap, box, label) in enumerate(scenes):
    sid = f's{i}'; sections, tweens, t = [], [], 0.0
    if key == 'title':
        sections.append(f'''<div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080" data-duration="{d}">
  <div class="stage card-stage" id="{sid}-stage">
    <svg class="mark" id="{sid}-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg>
    <p class="eyebrow" id="{sid}-eyebrow"><span class="dot"></span>StimaPulse walkthrough</p>
    <h1 id="{sid}-h1">From your electricity bill to a finished proposal</h1>
    <p class="sub" id="{sid}-sub">What a first-time user sees, step by step.</p>
  </div>
</div>''')
        tweens += [f'tl.fromTo("#{sid}-mark", {{opacity:0, y:24}}, {{opacity:1, y:0, duration:0.7, ease:"power3.out"}}, {t + 0.2});',
                   f'tl.fromTo("#{sid}-eyebrow", {{opacity:0, y:16}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, {t + 0.45});',
                   f'tl.fromTo("#{sid}-h1", {{opacity:0, y:28}}, {{opacity:1, y:0, duration:0.8, ease:"power3.out"}}, {t + 0.6});',
                   f'tl.fromTo("#{sid}-sub", {{opacity:0, y:16}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, {t + 1.0});',
                   f'tl.to("#{sid}-stage", {{opacity:0, duration:0.35, ease:"power1.in"}}, {t + d - 0.35});']
    elif key == 'end':
        sections.append(f'''<div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080" data-duration="{d}">
  <div class="stage card-stage" id="{sid}-stage">
    <svg class="mark" id="{sid}-mark" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg>
    <h1 id="{sid}-h1">stimapulse.com</h1>
    <p class="sub" id="{sid}-sub">Plan solar, storage and EV charging with clear estimates.</p>
    <p class="fine" id="{sid}-fine">All figures shown are estimates from a test project. Confirm with your installer before buying.</p>
  </div>
</div>''')
        tweens += [f'tl.fromTo("#{sid}-stage", {{opacity:0}}, {{opacity:1, duration:0.5, ease:"power1.out"}}, {t});',
                   f'tl.fromTo("#{sid}-mark", {{scale:0.85}}, {{scale:1, duration:0.8, ease:"power3.out"}}, {t});',
                   f'tl.fromTo("#{sid}-h1", {{opacity:0, y:24}}, {{opacity:1, y:0, duration:0.7, ease:"power3.out"}}, {t + 0.3});',
                   f'tl.fromTo("#{sid}-sub", {{opacity:0, y:16}}, {{opacity:1, y:0, duration:0.6, ease:"power3.out"}}, {t + 0.6});',
                   f'tl.fromTo("#{sid}-fine", {{opacity:0}}, {{opacity:1, duration:0.6}}, {t + 1.0});']
    else:
        s, tx, ty = zoom(box)
        sections.append(f'''<div id="root" data-composition-id="{sid}" data-width="1920" data-height="1080" data-duration="{d}">
  <div class="stage" id="{sid}-stage">
    <div class="topbar"><svg class="mini" viewBox="0 0 100 100" fill="none" aria-hidden="true">{LOGO}</svg><span class="step" id="{sid}-label">{label}</span></div>
    <div class="window" data-layout-allow-overflow><div class="cam" id="{sid}-cam"><img src="assets/shots/{key}.jpg" alt="{label} screen" width="1440" height="900"></div></div>
    <p class="caption" id="{sid}-cap"><span class="dot"></span>{cap}</p>
  </div>
</div>''')
        tweens += [f'tl.fromTo("#{sid}-stage", {{opacity:0}}, {{opacity:1, duration:0.45, ease:"power1.out"}}, {t});',
                   f'tl.fromTo("#{sid}-cam", {{scale:1, x:0, y:0}}, {{scale:{s}, x:{tx}, y:{ty}, duration:{round(d - 1.9, 2)}, ease:"power2.inOut"}}, {t + 0.9});',
                   f'tl.fromTo("#{sid}-cap", {{opacity:0, y:18}}, {{opacity:1, y:0, duration:0.55, ease:"power3.out"}}, {t + 0.35});',
                   f'tl.to("#{sid}-stage", {{opacity:0, duration:0.35, ease:"power1.in"}}, {round(t + d - 0.35, 2)});']
    write_scene(sid, d, sections[0], tweens)
    hosts.append(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{t_abs}" data-duration="{d}" data-track-index="1" data-width="1920" data-height="1080"></div>')
    t_abs = round(t_abs + d, 2)
html = f'''<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>StimaPulse walkthrough</title>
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
'''
open(f'{P}/index.html', 'w').write(html)
print('duration', total)
