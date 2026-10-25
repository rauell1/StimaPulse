# StimaPulse marketing kit

Brand film, social cards, flyer and copy, all generated from code with the
product's own design tokens (`src/app/globals.css`) and real captures of the
live product. Open `marketing/index.html` to browse and download everything.

## What is here

| Path | What it is |
|---|---|
| `launch-tour/` | The comprehensive 102-second Launch Tour & Feature Deep-Dive. An interactive, chapter-driven motion graphics engine featuring live Manim-style power vector flows, borehole hydraulic diagrams, customer portfolio tables, 1-click bankable proposals, supplier quote RFP normalization, AI bill auditing, and executive ROI waterfall calculations. Includes Web Audio synthesizer and WhisperX karaoke subtitles. Open `launch-tour/index.html` to watch it live. |
| `render-tour.mjs` | Renders high-resolution keyframe stills and multi-aspect posters from the launch tour into `out/launch-tour/`. |
| `film/` | The 37 second brand film. A canvas page that draws any moment with `window.renderAt(t)` and lays every scene out from the screen's aspect ratio, so one film plays at any size. Open `film/index.html` to watch it live. |
| `audio.mjs` | The original music, synthesised on the film's cue sheet. When a voiceover is present it is mixed on top with the music ducking under it, normalised to -14 LUFS. No samples or licences. |
| `voiceover.json`, `voiceover.py` | The voiceover script with a cue for each line, and the generator that speaks it with Kokoro, an open-weight (Apache 2.0) voice model that runs locally. |
| `render.mjs` | Renders the film to MP4 in 16:9, 9:16, 1:1 and 4:5, with poster frames. |
| `social/cards.html` | One responsive template for the social cards and the A4 flyer. `?card=hero&w=1200&h=630` renders any design at any size. |
| `stills.mjs` | Renders every card at each platform size, plus the flyer as PNG and print PDF. |
| `index.html` | The kit page: a player that picks the right cut for the viewer's device, downloads, a copy bank and the brand rules. |
| `out/` | Rendered files. |
| `fonts/` | Inter and Gelasio (SIL Open Font License), so renders never depend on the network. |

## Rebuild

Needs ffmpeg and the repo's Playwright (`npm ci`). Chromium is found at
`/opt/pw-browsers/chromium` or `CHROME_PATH`.

```bash
node marketing/render-tour.mjs                         # 11 launch tour keyframes + multi-aspect posters
node marketing/render.mjs                              # all four brand films, soundtrack, posters
node marketing/render.mjs --formats=portrait --scale=0.5   # quick preview of one cut
node marketing/render.mjs --stills=2.5,16,35 --formats=landscape   # check frames as PNG
node marketing/stills.mjs                              # all 11 social cards across 8 platform sizes + flyer
```

To change the voiceover, edit `voiceover.json` (each line has a start time and a
deadline) and regenerate it before rendering. Setup steps are at the top of
`voiceover.py`; the model files come from GitHub, so no account is needed.

```bash
.venv/bin/python marketing/voiceover.py --model-dir <model folder>   # writes out/voiceover.wav
.venv/bin/python marketing/voiceover.py --voice bf_emma ...          # try another voice
node marketing/render.mjs                                            # films pick it up
```

Without `out/voiceover.wav` the films render with music only.

## Film storyboard

| Time | Scene | Read |
|---|---|---|
| 0.0 | The bill | A small commercial bill counts up to KES 60,000 while a red line climbs. |
| 4.6 | Outage | Windows go dark, the generator starts and a diesel counter runs. A heartbeat line crosses the screen. |
| 8.2 | Logo | The heartbeat becomes the S pulse logo. Energy decisions, made simple. |
| 12.6 | Four answers | One bill in, four answers out: 16.74 kWp, 15 kW, 6.0 kWh, KES 49,932 a month, about 3.7 years payback. |
| 18.4 | Hour by hour | A business day sweeps by: solar, battery, grid and demand, with battery charge. |
| 23.2 | Workspace | Real results and proposal screens on a laptop, the live site on a phone. |
| 27.8 | Supplier quotes | Three quotes line up on one basis and the best value is checked. |
| 31.6 | End card | Start with this month's bill. Try the free calculator at stimapulse.com. |

## Accuracy rules

- Figures in scene 4 and on the cards are the live free calculator's estimate for
  a typical Small Commercial business on a KES 60,000 monthly bill. They are
  labelled illustrative wherever they appear.
- Bills, diesel cost, the hourly day and supplier quotes are illustrative and
  labelled as such. Supplier quotes are marked as part of Pro.
- Brand: the current S pulse logo only, moss on light and acid on dark, as
  required for all platform communications in `AGENTS.md`.
