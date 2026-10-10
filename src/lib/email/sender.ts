import { z } from "zod";

/** Preserve the verified mailbox while using the platform's display name. */
export function brandedSender(configured: string): string {
  const value = configured.trim();
  const bracketed = value.match(/^[^<>\r\n]*<([^<>\r\n]+)>$/);
  const mailbox = bracketed ? bracketed[1].trim() : value;
  if (!z.email().safeParse(mailbox).success || /[\r\n]/.test(value)) {
    throw new Error("EMAIL_FROM must contain one valid verified sender mailbox.");
  }
  return `StimaPulse <${mailbox}>`;
}
