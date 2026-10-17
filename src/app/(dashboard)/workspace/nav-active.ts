export type NavDestination = {
  href: string;
  label: string;
  description: string;
  exact?: boolean;
  emphasized?: boolean;
  /** Other route prefixes that belong to this destination (for example the equipment tabs). */
  also?: readonly string[];
};

function underPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Whether a sidebar destination should show as the current page. */
export function isDestinationActive(destination: NavDestination, pathname: string): boolean {
  if (destination.exact) return pathname === destination.href;
  return [destination.href, ...(destination.also ?? [])].some((prefix) => underPrefix(pathname, prefix));
}
