import { z } from "zod";

/**
 * Validation for the early-access waitlist. Email-only capture, so the schema
 * is deliberately minimal; the server remains the authority on uniqueness.
 */
export const joinWaitlistSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
});

export type JoinWaitlistInput = z.infer<typeof joinWaitlistSchema>;
