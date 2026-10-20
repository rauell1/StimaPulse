import { describe, expect, it } from "vitest";
import { likePattern, recentCustomers, type CustomerListItem } from "./queries";

const customer = (name: string, day: number): CustomerListItem => ({
  id: name, name, contactName: null, phone: null, email: null, projectCount: 0,
  lastActivityAt: new Date(Date.UTC(2026, 9, day)),
});

describe("customer queries helpers", () => {
  it("searches by plain substring, escaping LIKE wildcards", () => {
    expect(likePattern("acme")).toBe("%acme%");
    expect(likePattern("50%_off\\")).toBe("%50\\%\\_off\\\\%");
  });

  it("puts the most recently active customers first", () => {
    const list = [customer("Old", 1), customer("Newest", 20), customer("Middle", 10)];
    expect(recentCustomers(list, 2).map((c) => c.name)).toEqual(["Newest", "Middle"]);
    expect(list.map((c) => c.name)).toEqual(["Old", "Newest", "Middle"]);
  });
});
