/**
 * Meta Pixel for advertising measurement and retargeting on Facebook and
 * Instagram. It loads only after the visitor accepts marketing, and only when
 * NEXT_PUBLIC_META_PIXEL_ID is set. Events are sent from public pages only:
 * workspace, account and token-bearing URLs (password resets, invitations,
 * email confirmations, supplier links) never reach Meta.
 */

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: Fbq;
  loaded: boolean;
  version: string;
  /** Stops fbevents.js sending its own PageView on history changes; page views are sent per allowed path instead. */
  disablePushState?: boolean;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export const META_PIXEL_SCRIPT = "https://connect.facebook.net/en_US/fbevents.js";

/** Pixel IDs are numeric; anything else (a stray quote, a placeholder) leaves the pixel off. */
export function parseMetaPixelId(value: string | undefined): string | null {
  const id = value?.trim() ?? "";
  return /^\d{6,20}$/.test(id) ? id : null;
}

export const META_PIXEL_ID = parseMetaPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);

/**
 * Public pages worth building audiences from. An allowlist rather than a
 * blocklist, so a new private or token-bearing route stays private by default.
 */
export const RETARGETING_PATHS = [
  "/",
  "/articles",
  "/battery-storage",
  "/commercial-solar",
  "/company",
  "/contact",
  "/deliverables",
  "/ev-charging",
  "/guides",
  "/how-it-works",
  "/kenya-electricity-tariffs",
  "/methodology",
  "/pricing",
  "/solar",
  "/solar-sizing",
  "/solar-water-pumping",
  "/solutions",
  "/tools/solar-calculator",
  "/trust",
  // The waitlist form lives on the sign-in and register pages.
  "/auth/sign-in",
  "/auth/register",
] as const;

export function isRetargetingPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return RETARGETING_PATHS.some(path => path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`));
}

/** Campaign tags that are safe to pass on; any other query parameter may carry a token or redirect target. */
const CAMPAIGN_PARAM = /^(utm_[a-z_]+|fbclid|gclid)$/i;

/**
 * Whether the current page may send events to Meta: a public path, and no
 * query parameters beyond campaign tags. Meta records the full URL, and the
 * sign-in page's ?next= can hold an invitation or supplier link.
 */
export function isRetargetingLocation(pathname: string | null | undefined, search: string): boolean {
  if (!isRetargetingPath(pathname)) return false;
  return [...new URLSearchParams(search).keys()].every(key => CAMPAIGN_PARAM.test(key));
}

/** The queueing stub from Meta's base code, so commands sent before fbevents.js loads are kept. */
export function ensureFbq(): Fbq {
  if (window.fbq) return window.fbq;
  // Queue the arguments object, as Meta's snippet does, so fbevents.js replays it unchanged.
  const fbq = function () {
    // eslint-disable-next-line prefer-rest-params
    const args = arguments;
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  return fbq;
}
