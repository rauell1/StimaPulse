import { expect, it } from "vitest";
import { foreignKeyAction } from "./foreign-key-action";
it.each(["CASCADE", "RESTRICT", "NO ACTION", "SET NULL", "SET DEFAULT"])("preserves the complete %s action", action => {
  const definition = `FOREIGN KEY (request_id) REFERENCES requests(id) ON UPDATE SET DEFAULT ON DELETE ${action}`;
  expect(foreignKeyAction(definition, "DELETE")).toBe(action.toLowerCase());
  expect(foreignKeyAction(definition, "UPDATE")).toBe("set default");
});
it("normalizes case/spacing and defaults omitted actions", () => {
  expect(foreignKeyAction("on delete set   null", "DELETE")).toBe("set null");
  expect(foreignKeyAction("ON DELETE CASCADE", "UPDATE")).toBe("no action");
});
