import { expect, it } from "vitest";
import { ownsUploadPath, uploadPrefix } from "./ownership";
it("binds uploads to both workspace and user and rejects traversal", () => {
  const path = uploadPrefix("org-a", "user-a") + "file-random";
  expect(ownsUploadPath(path, "org-a", "user-a")).toBe(true);
  expect(ownsUploadPath(path, "org-b", "user-a")).toBe(false);
  expect(ownsUploadPath(path, "org-a", "user-b")).toBe(false);
  for (const suffix of ["", "../private", "nested/file"]) expect(ownsUploadPath(uploadPrefix("org-a", "user-a") + suffix, "org-a", "user-a")).toBe(false);
});
