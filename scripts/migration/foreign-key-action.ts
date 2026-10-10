/** PostgreSQL FK actions can contain two words; keep them intact for drift checks. */
export function foreignKeyAction(definition: string, action: "DELETE" | "UPDATE"): string {
  const pattern = new RegExp(`\\bON\\s+${action}\\s+(NO\\s+ACTION|SET\\s+NULL|SET\\s+DEFAULT|CASCADE|RESTRICT)\\b`, "i");
  return (definition.match(pattern)?.[1] ?? "no action").toLowerCase().replace(/\s+/g, " ");
}
