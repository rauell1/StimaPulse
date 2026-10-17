# Visual guide

Pictures of how StimaPulse works, for onboarding, sales conversations and
marketing. Diagrams were made with the
[diagram-design](https://github.com/cathrynlavery/diagram-design) skill using a
StimaPulse skin (paper `#f5f4ed`, ink `#13241f`, moss `#275d4a`). The promo video
was made with [HyperFrames](https://github.com/heygen-com/hyperframes).

## Customer journey

![From a first visit to a supplier-ready proposal](diagrams/customer-journey.png)

Source: [diagrams/customer-journey.html](diagrams/customer-journey.html)

1. Visitors land on the website and can try the free estimate without an account.
2. Sign-in is for invited accounts. Anyone else joins the waitlist.
3. In the workspace, **Home** continues the current project or starts one.
4. **New assessment** has three steps: your power needs, your system, review and
   save. The draft saves as you work.
5. **Calculate my system** runs on the server, so the customer can leave the page.
6. Results show upfront cost, first-year savings and payback.
7. The proposal downloads as Word or PDF and feeds supplier quotes.

## System architecture

![How StimaPulse is put together](diagrams/system-architecture.png)

Source: [diagrams/system-architecture.html](diagrams/system-architecture.html)

One Next.js app on Vercel serves pages, APIs and calculations. Neon Auth handles
sign-in, Neon Postgres stores projects and runs, Upstash QStash runs background
jobs by calling the app back, and Vercel Blob keeps uploads and reports private.
NVIDIA models power the assistant and document reading. The Python solar service
is optional. See [ARCHITECTURE.md](ARCHITECTURE.md) for detail.

## Promo video

[stimapulse-promo.mp4](visuals/stimapulse-promo.mp4): 24 seconds, 1920x1080, no
audio. Scenes: logo, the four answers from one bill, the free calculator on desktop
and phone, the three assessment steps, and the call to action. All copy comes from
the live website.

To edit and re-render, copy `docs/visuals/promo-video` somewhere outside the repo,
add a `fonts/` folder with `Inter-Regular.otf`, `Inter-SemiBold.otf`,
`Inter-Bold.otf`, `LiberationSerif-Bold.ttf` and `LiberationSerif-BoldItalic.ttf`
(both families are SIL Open Font License), then run `npm run check` and
`npm run render`.

## First-view screenshots

Captured from https://stimapulse.com on 17 October 2026.

| Page | Screenshot |
|---|---|
| Home, desktop | ![Home](visuals/first-view/desktop-home.jpg) |
| How it works | ![How it works](visuals/first-view/desktop-how-it-works.jpg) |
| Sign in | ![Sign in](visuals/first-view/desktop-auth-sign-in.jpg) |
| Home, phone, first visit | ![Phone first visit](visuals/first-view/mobile-home-first-visit.jpg) |

### First-view observations

- **Cookie banner (fixed).** The banner, the floating "Cookie Settings" button and
  the preferences dialog were navy and orange with emoji. They now use the
  StimaPulse surface, ink, moss and acid tokens, and the phone banner is more
  compact. Note that the site's unlayered global CSS (`button { font: inherit }`,
  `p { text-align: justify }`) overrides Tailwind utilities, so these components
  mark font and alignment utilities important.
- **Sign-in headline (fixed).** The right-hand panel heading was justified by the
  global `p, li, dd, blockquote { text-align: justify }` rule, which stretched word
  gaps. Auth pages now align text to the start and balance the headline.
- **Signed-in workspace not captured yet.** The E2E account was rejected by
  production ("Incorrect email or password"). Updated credentials only reach a new
  session, so workspace screenshots need a fresh run.
