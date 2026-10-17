import json, sys
OUT = sys.argv[1]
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


# ---------- 1. Journey: 17 Oct baseline vs after PRs A to C ----------
stages = [
 ('Sign in', 'HIGH', 'HIGH', 'Email and password'),
 ('Create a project', 'MED-HIGH', 'MED-HIGH', 'Name and systems'),
 ('Your power needs', 'NEUTRAL', 'MED-HIGH', 'Price starts empty: “From your bill”'),
 ('Your system', 'MED-LOW', 'MED-HIGH', 'One plain card: kW, kWh, cost'),
 ('Review and calculate', 'LOW', 'MED-HIGH', 'Confirm first, missing fields listed'),
 ('Results and proposal', 'MED-HIGH', 'HIGH', 'Report opens; cost and payback first'),
]
lvl = {'HIGH': 100, 'MED-HIGH': 140, 'NEUTRAL': 180, 'MED-LOW': 220, 'LOW': 260}
cx = [64 + i * 224 + 100 for i in range(6)]
s = ['<svg viewBox="0 0 1440 480" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="journey-after-title journey-after-desc">',
     '<title id="journey-after-title">New-user journey before and after the simplification</title>',
     '<desc id="journey-after-desc">User journey map of six stages from sign-in to a proposal, comparing how a newcomer felt on 17 October with the expected feeling after the navigation, assessment and results changes; the biggest lift is at Review and calculate.</desc>',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>']
for i, st in enumerate(stages):
    s.append(t(cx[i], 40, f'STAGE {i+1}', 8, MUTED, MONO, ls='0.14em')); s.append(t(cx[i], 60, st[0], 12, INK, SANS, 600))
for y, lab in [(100, 'HIGH'), (180, 'NEUTRAL'), (260, 'LOW')]:
    s.append(f'<line x1="64" y1="{y}" x2="1384" y2="{y}" stroke="{RULE}" stroke-width="0.8"/>'); s.append(t(56, y + 4, lab, 8, MUTED, MONO, anchor='end', ls='0.10em'))
before = [(cx[i], lvl[st[1]]) for i, st in enumerate(stages)]
after = [(cx[i], lvl[st[2]]) for i, st in enumerate(stages)]
s.append(f'<polyline points="{" ".join(f"{x},{y}" for x, y in before)}" fill="none" stroke="{MUTED}" stroke-width="1.5" stroke-dasharray="5,4" stroke-linejoin="round"/>')
s.append(f'<polyline points="{" ".join(f"{x},{y}" for x, y in after)}" fill="none" stroke="{INK}" stroke-width="2" stroke-linejoin="round"/>')
for i, (x, y) in enumerate(before): s.append(f'<circle cx="{x}" cy="{y}" r="4" fill="{PAPER}" stroke="{MUTED}" stroke-width="1.5"/>')
for i, (x, y) in enumerate(after): s.append(f'<circle cx="{x}" cy="{y}" r="5" fill="{ACCENT if i == 4 else INK}"/>')
s.append(f'<line x1="64" y1="300" x2="1384" y2="300" stroke="{RULE}" stroke-width="0.8"/>')
s.append(t(56, 328, 'CHANGE', 8, MUTED, MONO, anchor='end', ls='0.14em'))
for i, st in enumerate(stages):
    words = st[3].split(' ')
    line1, line2 = ' '.join(words[:4]), ' '.join(words[4:])
    s.append(t(cx[i], 328, line1, 11, INK, SANS, 600 if i == 4 else None))
    if line2: s.append(t(cx[i], 344, line2, 11, INK, SANS, 600 if i == 4 else None))
s.append(f'<line x1="40" y1="392" x2="1384" y2="392" stroke="{RULE}" stroke-width="0.8"/>'); s.append(t(40, 412, 'LEGEND', 8, MUTED, MONO, anchor='start', ls='0.18em'))
s.append(f'<line x1="40" y1="436" x2="56" y2="436" stroke="{MUTED}" stroke-width="1.5" stroke-dasharray="5,4"/>'); s.append(t(64, 440, '17 Oct baseline (observed)', 9, MUTED, SANS, anchor='start'))
s.append(f'<line x1="264" y1="436" x2="280" y2="436" stroke="{INK}" stroke-width="2"/><circle cx="272" cy="436" r="3" fill="{INK}"/>'); s.append(t(288, 440, 'After PRs A to C (expected, from design review)', 9, MUTED, SANS, anchor='start'))
s.append(f'<circle cx="584" cy="436" r="4" fill="{ACCENT}"/>'); s.append(t(596, 440, 'Biggest lift', 9, MUTED, SANS, anchor='start'))
s.append('</svg>')
open(f'{OUT}/journey-after.html', 'w').write(page('journey-after', 'User journey · before and after', 'From sign-in to a proposal, before and after', '\n'.join(s), 1440,
 'The dashed line is how the 17 Oct walkthrough felt. The solid line is the expected feeling after PRs A to C, judged from the changed screens, not measured with users.'))

# ---------- 2. Workspace page map overview, after ----------
W = 1200
s = [f'<svg viewBox="0 0 {W} 400" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="page-map-overview-after-title page-map-overview-after-desc">',
     '<title id="page-map-overview-after-title">Workspace page map after the simplification</title>',
     '<desc id="page-map-overview-after-desc">Tree of the StimaPulse workspace sidebar groups after the change; pages that were reachable only by URL are now linked from the pages that need them.</desc>',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>']
groups = [('Your work', 'Home · Projects · New assessment', False), ('Project tools', 'Equipment · Try · Water · AI', False), ('Organization', 'Support · Plan · Team · Account', False), ('Now linked', 'Compare · Prices · AI · /account', True)]
gw, gh, gy = 248, 64, 200
gx = [40 + i * (gw + 40) for i in range(4)]
s += bus(W / 2, 108, [(x + gw / 2, gy) for x in gx], 156)
s += node(W / 2 - 120, 52, 240, 56, 'Workspace', 'sidebar + top bar', group=True)
for (name, sub, focal), x in zip(groups, gx): s += node(x, gy, gw, gh, name, sub, focal=focal, group=not focal)
s.append(t(gx[3] + gw / 2, gy + gh + 28, 'from Projects, Quotes and the sidebar', 9, ACCENT, MONO))
s += legend(320, [('group', 'Sidebar group'), ('focal', 'Was URL-only, now linked')], W)
s.append('</svg>')
open(f'{OUT}/page-map-overview-after.html', 'w').write(page('page-map-overview-after', 'Page map · overview · after', 'How the workspace is organised now', '\n'.join(s), W,
 'Compare is linked from Projects and asks for two options; Electricity prices from Quotes and costs; StimaPulse AI from the sidebar; /account opens the workspace account page.'))

# ---------- 3. Project journey detail, after ----------
s = [f'<svg viewBox="0 0 {W} 460" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="page-map-project-after-title page-map-project-after-desc">',
     '<title id="page-map-project-after-title">Inside a project option, after</title>',
     '<desc id="page-map-project-after-desc">Tree of the pages under one project option after the change: the Results stage opens the latest final report, and the proposal follows it.</desc>',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>']
kids = [('1. Project', 'summary + history', False), ('2. Assessment', '3 plain steps', False), ('3. Results', 'Your system report', True), ('4. Proposal', 'cost and payback first', False), ('5. Quotes and costs', 'Pro tabs badged', False)]
kw, kh, ky = 192, 56, 236
kx = [40 + i * (kw + 32) for i in range(5)]
s += bus(W / 2, 92, [(W / 2, 128)], 110)
s += node(W / 2 - 110, 40, 220, 52, 'Projects', '/workspace/projects', group=True)
s += bus(W / 2, 180, [(x + kw / 2, ky) for x in kx], 208)
s += node(W / 2 - 110, 128, 220, 52, 'Project option', '/projects/[scenarioId]', group=True)
for (name, sub, f), x in zip(kids, kx): s += node(x, ky, kw, kh, name, sub, focal=f)
s += bus(kx[0] + kw / 2, ky + kh, [(kx[0] + kw / 2, 340)], 316)
s += node(kx[0], 340, kw, 56, 'Quick estimates', 'behind a toggle')
s += legend(412, [('group', 'Container page'), ('page', 'Journey stage'), ('focal', 'Changed destination')], W)
s.append('</svg>')
open(f'{OUT}/page-map-project-after.html', 'w').write(page('page-map-project-after', 'Page map · detail · after', 'Inside a project option, now', '\n'.join(s), W,
 '“3. Results” opens the latest final report, and a finished calculation lands there. Browser quick estimates sit behind “Show quick estimates” in calculation history.'))

# ---------- 4. Admin map by task ----------
s = [f'<svg viewBox="0 0 {W} 460" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="admin-map-title admin-map-desc">',
     '<title id="admin-map-title">Admin pages grouped by task</title>',
     '<desc id="admin-map-desc">Tree of the StimaPulse admin hub with five task groups; the two riskiest actions, suspending a workspace and sending a newsletter, are highlighted under their groups.</desc>',
     f'<rect width="100%" height="100%" fill="{PAPER}"/>']
ag = [('People and orgs', 'orgs · invites · support'), ('Plans and billing', 'requests · payments'), ('Content and email', 'newsletters · banner'), ('Catalog', 'equipment · prices'), ('Health and audit', 'health · audit · usage')]
aw, ah, ay = 192, 56, 196
ax = [40 + i * (aw + 32) for i in range(5)]
s += bus(W / 2, 96, [(x + aw / 2, ay) for x in ax], 152)
s += node(W / 2 - 110, 40, 220, 56, 'Admin hub', '/workspace/admin', group=True)
for (name, sub), x in zip(ag, ax): s += node(x, ay, aw, ah, name, sub, group=True)
s += bus(ax[0] + aw / 2, ay + ah, [(ax[0] + aw / 2, 316)], 288)
s += node(ax[0], 316, aw, 56, 'Suspend workspace', 'confirm · audit', focal=True)
s += bus(ax[2] + aw / 2, ay + ah, [(ax[2] + aw / 2, 316)], 288)
s += node(ax[2], 316, aw, 56, 'Send newsletter', 'confirm · audit', focal=True)
s += legend(392, [('group', 'Task group'), ('focal', 'Riskiest action')], W)
s.append('</svg>')
open(f'{OUT}/admin-map.html', 'w').write(page('admin-map', 'Admin · page map by task', 'Admin pages, grouped by what you are doing', '\n'.join(s), W,
 'Every admin page now shows this grouping. Suspending blocks every member of a workspace; sending a newsletter emails a whole audience. Both now ask first in plain words and are recorded in the audit log.'))
