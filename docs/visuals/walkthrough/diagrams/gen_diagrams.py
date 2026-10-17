import json, sys
OUT = sys.argv[1]; thumbs = json.load(open(sys.argv[2]))
PAPER, INK, MUTED, ACCENT, ACID = '#f5f4ed', '#13241f', '#4f5c56', '#275d4a', '#d9f95f'
RULE = 'rgba(19,36,31,0.12)'; ACCENT_TINT = 'rgba(39,93,74,0.08)'; ACCENT_HALF = 'rgba(39,93,74,0.55)'
SANS = '"Avenir Next","Segoe UI",system-ui,sans-serif'; SERIF = 'Georgia,"Times New Roman",serif'; MONO = 'ui-monospace,"SFMono-Regular",Menlo,monospace'
def page(slug, eyebrow, title, svg, width, note):
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{title} · StimaPulse</title>
  <style>
    *, *::before, *::after {{ box-sizing: border-box; margin: 0; padding: 0; }}
    :root {{ --paper:{PAPER}; --ink:{INK}; --muted:{MUTED}; --accent:{ACCENT}; --acid:{ACID}; }}
    body {{ font-family: {SANS}; background: var(--paper); color: var(--ink); padding: 3rem 2rem; }}
    .frame {{ max-width: {width}px; margin: 0 auto; }}
    .eyebrow {{ font-family: {MONO}; font-size: .66rem; font-weight: 500; letter-spacing: .18em; text-transform: uppercase; color: var(--muted); margin-bottom: .5rem; }}
    .eyebrow::before {{ content: ""; display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--acid); margin-right: 8px; vertical-align: 0; }}
    h1 {{ font-family: {SERIF}; font-size: clamp(1.5rem, 2.4vw + .75rem, 2rem); font-weight: 400; letter-spacing: -.02em; line-height: 1.15; margin-bottom: 1.5rem; }}
    .scroll {{ overflow-x: auto; }}
    svg {{ width: 100%; min-width: {width}px; display: block; }}
    .note {{ margin-top: 1rem; font-family: {SERIF}; font-style: italic; color: var(--muted); font-size: .95rem; max-width: 70ch; }}
  </style>
</head>
<body>
  <div class="frame">
    <p class="eyebrow">{eyebrow}</p>
    <h1>{title}</h1>
    <div class="scroll">
{svg}
    </div>
    <p class="note">{note}</p>
  </div>
</body>
</html>
'''
def t(x, y, s, size=12, fill=INK, family=SANS, weight=None, anchor='middle', ls=None):
    w = f' font-weight="{weight}"' if weight else ''; l = f' letter-spacing="{ls}"' if ls else ''
    return f'<text x="{x}" y="{y}" fill="{fill}" font-size="{size}" font-family=\'{family}\' text-anchor="{anchor}"{w}{l}>{s}</text>'

# ---------- 1. Journey overview ----------
stages = [
 ('Sign in', 'HIGH', 'Email + password, 2 s', '/auth/sign-in', 'signin'),
 ('Create a project', 'MED-HIGH', 'New project, name, systems', '/workspace/projects', 'create'),
 ('Your power needs', 'NEUTRAL', 'Bill price, daily kWh', '/workspace/plan · step 1', 'power'),
 ('Your system', 'MED-LOW', 'Reads MPPT, Voc, BMS checks', '/workspace/plan · step 2', 'system'),
 ('Review and calculate', 'LOW', 'Blocked twice by empty fields', '/workspace/plan · step 3', 'review'),
 ('Results and proposal', 'MED-HIGH', 'Cost, savings, payback', '/workspace/projects/[id]', 'results'),
]
lvl = {'HIGH': 100, 'MED-HIGH': 140, 'NEUTRAL': 180, 'MED-LOW': 220, 'LOW': 260}
cx = [64 + i * 224 + 100 for i in range(6)]
trough = 4
s = ['<svg viewBox="0 0 1440 640" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="journey-overview-title journey-overview-desc">',
     '<title id="journey-overview-title">First proposal: a new user\'s signed-in journey</title>',
     '<desc id="journey-overview-desc">User journey map of the six stages a first-time user clicked through on StimaPulse, from sign-in to a finished proposal, with a sentiment curve that dips at Review and calculate.</desc>',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>']
for i, (name, *_ ) in enumerate(stages):
    s.append(t(cx[i], 40, f'STAGE {i+1}', 8, MUTED, MONO, ls='0.14em')); s.append(t(cx[i], 60, name, 12, INK, SANS, 600))
for y, lab in [(100, 'HIGH'), (180, 'NEUTRAL'), (260, 'LOW')]:
    s.append(f'<line x1="64" y1="{y}" x2="1384" y2="{y}" stroke="{RULE}" stroke-width="0.8"/>'); s.append(t(56, y + 4, lab, 8, MUTED, MONO, anchor='end', ls='0.10em'))
pts = [(cx[i], lvl[st[1]]) for i, st in enumerate(stages)]
s.append(f'<polyline points="{" ".join(f"{x},{y}" for x, y in pts[:trough])}" fill="none" stroke="{MUTED}" stroke-width="1.5" stroke-linejoin="round"/>')
s.append(f'<polyline points="{pts[trough-1][0]},{pts[trough-1][1]} {pts[trough][0]},{pts[trough][1]}" fill="none" stroke="{ACCENT}" stroke-width="2" stroke-linejoin="round"/>')
s.append(f'<polyline points="{pts[trough][0]},{pts[trough][1]} {pts[trough+1][0]},{pts[trough+1][1]}" fill="none" stroke="{MUTED}" stroke-width="1.5"/>')
for i, (x, y) in enumerate(pts): s.append(f'<circle cx="{x}" cy="{y}" r="5" fill="{ACCENT if i == trough else MUTED}"/>')
for y in (280, 376, 412): s.append(f'<line x1="64" y1="{y}" x2="1384" y2="{y}" stroke="{RULE}" stroke-width="0.8"/>')
s.append(t(56, 304, 'ACTIONS', 8, MUTED, MONO, anchor='end', ls='0.14em')); s.append(t(56, 398, 'ROUTE', 8, MUTED, MONO, anchor='end', ls='0.14em')); s.append(t(56, 476, 'SCREEN', 8, MUTED, MONO, anchor='end', ls='0.14em'))
for i, st in enumerate(stages):
    s.append(t(cx[i], 300, st[2], 12)); s.append(t(cx[i], 398, st[3], 9, MUTED, MONO))
    x0 = 64 + i * 224 + 4
    s.append(f'<rect x="{x0 - 1}" y="423" width="194" height="122" rx="4" fill="{PAPER}" stroke="{ACCENT if i == trough else RULE}" stroke-width="{1.5 if i == trough else 1}"/>')
    s.append(f'<image href="{thumbs[st[4]]}" x="{x0}" y="424" width="192" height="120" preserveAspectRatio="xMidYMid slice"><title>{st[0]} screen</title></image>')
px = 64 + trough * 224 + 8
for j, lab in enumerate(['FIVE REQUIRED FIELDS, NO HINT', 'RESULTS SAY “NOT READY YET”']):
    y = 316 + j * 22
    s.append(f'<rect x="{px}" y="{y}" width="184" height="16" rx="2" fill="{ACCENT_TINT}" stroke="{ACCENT_HALF}" stroke-width="0.8" stroke-dasharray="3,3"/>'); s.append(t(px + 92, y + 11, lab, 8, ACCENT, MONO, ls='0.02em'))
s.append(f'<line x1="40" y1="576" x2="1384" y2="576" stroke="{RULE}" stroke-width="0.8"/>'); s.append(t(40, 596, 'LEGEND', 8, MUTED, MONO, anchor='start', ls='0.18em'))
s.append(f'<line x1="40" y1="616" x2="56" y2="616" stroke="{MUTED}" stroke-width="1.5"/><circle cx="48" cy="616" r="3" fill="{MUTED}"/>'); s.append(t(64, 620, 'How the newcomer felt', 9, MUTED, SANS, anchor='start'))
s.append(f'<line x1="232" y1="616" x2="248" y2="616" stroke="{ACCENT}" stroke-width="2"/><circle cx="240" cy="616" r="3" fill="{ACCENT}"/>'); s.append(t(256, 620, 'Lowest point (trough)', 9, MUTED, SANS, anchor='start'))
s.append(f'<rect x="424" y="612" width="16" height="8" rx="2" fill="{ACCENT_TINT}" stroke="{ACCENT_HALF}" stroke-width="0.8" stroke-dasharray="3,3"/>'); s.append(t(448, 620, 'Friction found', 9, MUTED, SANS, anchor='start'))
s.append('</svg>')
open(f'{OUT}/journey-overview.html', 'w').write(page('journey-overview', 'User journey · signed-in walkthrough 17 Oct 2026', 'From sign-in to a finished proposal', '\n'.join(s), 1440,
 'Drawn from the clicks actually made on stimapulse.com with a Free-plan test account. Screens are real captures taken before the fixes in this change.'))

# ---------- tree helpers ----------
def node(x, y, w, h, name, sub, focal=False, group=False):
    fill = ACCENT_TINT if focal else ('#ffffff' if not group else PAPER)
    stroke = ACCENT if focal else (INK if group else 'rgba(19,36,31,0.35)')
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{PAPER}"/>', f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" stroke="{stroke}" stroke-width="{1.2 if focal or group else 0.8}"/>']
    out.append(t(x + w / 2, y + (h / 2 - 2 if sub else h / 2 + 4), name, 12, ACCENT if focal else INK, SANS, 600))
    if sub: out.append(t(x + w / 2, y + h / 2 + 14, sub, 9, MUTED, MONO))
    return out
def bus(px, py, children, ybus):
    out = [f'<line x1="{px}" y1="{py}" x2="{px}" y2="{ybus}" stroke="{MUTED}" stroke-width="1"/>']
    xs = [c[0] for c in children]
    out.append(f'<line x1="{min(xs + [px])}" y1="{ybus}" x2="{max(xs + [px])}" y2="{ybus}" stroke="{MUTED}" stroke-width="1"/>')
    for x, y in children: out.append(f'<line x1="{x}" y1="{ybus}" x2="{x}" y2="{y}" stroke="{MUTED}" stroke-width="1"/>')
    return out
def legend(y, items, width):
    out = [f'<line x1="40" y1="{y}" x2="{width - 40}" y2="{y}" stroke="{RULE}" stroke-width="0.8"/>', t(40, y + 20, 'LEGEND', 8, MUTED, MONO, anchor='start', ls='0.18em')]
    x = 40
    for kind, label in items:
        if kind == 'group': out.append(f'<rect x="{x}" y="{y+36}" width="16" height="10" rx="2" fill="{PAPER}" stroke="{INK}" stroke-width="1.2"/>')
        elif kind == 'page': out.append(f'<rect x="{x}" y="{y+36}" width="16" height="10" rx="2" fill="#ffffff" stroke="rgba(19,36,31,0.35)" stroke-width="0.8"/>')
        else: out.append(f'<rect x="{x}" y="{y+36}" width="16" height="10" rx="2" fill="{ACCENT_TINT}" stroke="{ACCENT}" stroke-width="1.2"/>')
        out.append(t(x + 24, y + 45, label, 9, MUTED, SANS, anchor='start')); x += 200
    return out

# ---------- 2. Page map overview ----------
W = 1200
s = [f'<svg viewBox="0 0 {W} 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="page-map-overview-title page-map-overview-desc">',
     '<title id="page-map-overview-title">Workspace page map</title>',
     '<desc id="page-map-overview-desc">Tree of the StimaPulse workspace: the sidebar groups Your work, Project tools and Organization, plus pages that no visible link reaches.</desc>',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>']
groups = [('Your work', 'Home · Projects · New assessment', False), ('Project tools', 'Equipment · Try an idea · Water', False), ('Organization', 'Support · Plan · Team · Settings', False), ('Not linked anywhere', 'Compare · Prices · Assistant · /account', True)]
gw, gh, gy = 248, 64, 200
gx = [40 + i * (gw + 40) for i in range(4)]
s += bus(W / 2, 108, [(x + gw / 2, gy) for x in gx], 156)
s += node(W / 2 - 120, 52, 240, 56, 'Workspace', 'sidebar + top bar', group=True)
for (name, sub, focal), x in zip(groups, gx): s += node(x, gy, gw, gh, name, sub, focal=focal, group=not focal)
s.append(t(gx[3] + gw / 2, gy + gh + 28, 'reached only by typing the URL', 9, ACCENT, MONO))
s += legend(320, [('group', 'Sidebar group'), ('focal', 'Hard to find')], W)
s.append('</svg>')
open(f'{OUT}/page-map-overview.html', 'w').write(page('page-map-overview', 'Page map · overview', 'How the workspace is organised', '\n'.join(s), W,
 'Click-through discovery from Home reached 28 routes. Four listed routes were reached only by URL, and /workspace/projects/compare redirects to Projects without its query.'))

# ---------- 3. Page map detail: project journey ----------
s = [f'<svg viewBox="0 0 {W} 460" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="page-map-project-title page-map-project-desc">',
     '<title id="page-map-project-title">Inside a project option</title>',
     '<desc id="page-map-project-desc">Tree of the pages under one project option, following the five-stage project journey, with the engineering report reachable only from calculation history.</desc>',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>']
kids = [('1. Project', 'summary + history', False), ('2. Assessment', '3 guided steps', False), ('3. Results', 'links to 1. Project', False), ('4. Proposal', '/proposal/[runId]', False), ('5. Quotes and costs', '6 tabs · 5 are Pro', False)]
kw, kh, ky = 192, 56, 236
kx = [40 + i * (kw + 32) for i in range(5)]
s += bus(W / 2, 92, [(W / 2, 128)], 110)
s += node(W / 2 - 110, 40, 220, 52, 'Projects', '/workspace/projects', group=True)
s += bus(W / 2, 180, [(x + kw / 2, ky) for x in kx], 208)
s += node(W / 2 - 110, 128, 220, 52, 'Project option', '/projects/[scenarioId]', group=True)
for (name, sub, f), x in zip(kids, kx): s += node(x, ky, kw, kh, name, sub)
s += bus(kx[0] + kw / 2, ky + kh, [(kx[0] + kw / 2, 340)], 316)
s += node(kx[0], 340, kw, 56, 'Engineering report', 'history badge only', focal=True)
s += legend(412, [('group', 'Container page'), ('page', 'Journey stage'), ('focal', 'Hard to find')], W)
s.append('</svg>')
open(f'{OUT}/page-map-project.html', 'w').write(page('page-map-project', 'Page map · detail', 'Inside a project option', '\n'.join(s), W,
 '“3. Results” returns to the project summary; the full engineering report opens only from the small “Engineering report” badge in calculation history.'))
