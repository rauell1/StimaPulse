import { z } from "zod";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} is too long.`)
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional()
    .transform((value) => value ?? null);

export const customerInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter the customer's name.")
    .max(200, "Customer name is too long."),
  contactName: optionalText(200, "Contact name"),
  phone: optionalText(40, "Phone number"),
  email: optionalText(254, "Email").refine(
    (value) => value === null || z.string().email().safeParse(value).success,
    "Enter a valid email address or leave it blank.",
  ),
  notes: optionalText(2000, "Notes"),
});

export type CustomerInput = z.infer<typeof customerInputSchema>;

/** Reads the customer fields a form posts; absent fields count as blank. */
export function customerFormValues(formData: FormData) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" ? value : "";
  };
  return {
    name: text("name"),
    contactName: text("contactName"),
    phone: text("phone"),
    email: text("email"),
    notes: text("notes"),
  };
}
