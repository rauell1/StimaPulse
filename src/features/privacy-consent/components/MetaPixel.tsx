"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ensureFbq, isRetargetingLocation, isRetargetingPath, META_PIXEL_SCRIPT } from "../engine/meta-pixel";

// fbevents.js warns on a second init of the same ID, which happens when consent is withdrawn and given again.
const initialized = new Set<string>();

/**
 * Loads Meta Pixel. Render only after the visitor accepts marketing. Setup
 * runs from module code rather than Meta's inline snippet, so the nonce-based
 * CSP needs no `unsafe-inline`. The script loads on the first public page and
 * a PageView is sent for each public page; other pages send nothing.
 */
export function MetaPixel({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();
  const allowed = isRetargetingPath(pathname);
  const [load, setLoad] = useState(allowed);
  if (allowed && !load) setLoad(true);

  useEffect(() => {
    const fbq = ensureFbq();
    fbq.disablePushState = true;
    fbq("consent", "grant");
    if (!initialized.has(pixelId)) {
      // No automatic button-click events or page metadata scraping.
      fbq("set", "autoConfig", false, pixelId);
      fbq("init", pixelId);
      initialized.add(pixelId);
    }
    // Unmounts when marketing consent is withdrawn; the loaded script stays in the page, so stop it sending.
    return () => fbq("consent", "revoke");
  }, [pixelId]);

  useEffect(() => {
    // Checked again with the query string: a public page with a token in its URL sends nothing.
    if (allowed && isRetargetingLocation(pathname, window.location.search)) ensureFbq()("track", "PageView");
  }, [allowed, pathname]);

  return load ? <Script src={META_PIXEL_SCRIPT} strategy="afterInteractive" /> : null;
}
