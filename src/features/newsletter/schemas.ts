import { z } from "zod";
import { EMAIL_CATEGORIES } from "@/lib/email/categories";

/**
 * Validation for newsletter inputs. The category list is bounded to the known
 * enum so arbitrary values can never reach the database or an email template.
 */

const categorySchema = z.enum(EMAIL_CATEGORIES);

export const subscribeSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
  categories: z.array(categorySchema).max(EMAIL_CATEGORIES.length).default([]),
});

export const accountPreferenceSchema = z.object({
  subscribed: z.boolean(),
  categories: z.array(categorySchema).max(EMAIL_CATEGORIES.length).default([]),
});

export type SubscribeInput = z.infer<typeof subscribeSchema>;
export type AccountPreferenceInput = z.infer<typeof accountPreferenceSchema>;
