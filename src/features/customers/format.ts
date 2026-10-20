/** "Jane Wanjiru · +254 700 000000 · jane@acme.co.ke", skipping blanks. */
export function contactLine(customer: { contactName: string | null; phone: string | null; email: string | null }): string {
  return [customer.contactName, customer.phone, customer.email].filter(Boolean).join(" · ");
}

export function projectCountLabel(count: number): string {
  if (count === 0) return "No projects yet";
  return `${count} ${count === 1 ? "project" : "projects"}`;
}
