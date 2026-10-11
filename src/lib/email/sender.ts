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


/** Brand every subject, including admin-authored communications. */
export function brandedSubject(subject: string): string {
  const clean = subject.trim().replace(/[\r\n]+/g, " ");
  if (!clean) throw new Error("Email subject is required.");
  return /\bStimaPulse\b/i.test(clean) ? clean : `StimaPulse | ${clean}`;
}
