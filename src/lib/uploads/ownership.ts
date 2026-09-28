export function uploadPrefix(organizationId: string, authUserId: string): string {
  return `uploads/${encodeURIComponent(organizationId)}/${encodeURIComponent(authUserId)}/`;
}
export function ownsUploadPath(pathname: string, organizationId: string, authUserId: string): boolean {
  const prefix = uploadPrefix(organizationId, authUserId);
  return pathname.startsWith(prefix) && pathname.length > prefix.length && !pathname.slice(prefix.length).includes("/") && !pathname.includes("..");
}
