import { describe, expect, it, vi } from "vitest";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: <T,>(initial: T) => [initial, () => undefined],
  useEffect: (fn: () => void) => {
    fn();
  },
  useRef: () => ({ current: null }),
  useMemo: <T,>(fn: () => T) => fn(),
  useCallback: <T,>(fn: T) => fn,
}));

const { WorkspaceQuickSearch } = await import("./quick-search");

describe("WorkspaceQuickSearch command palette", () => {
  it("renders the quick search trigger button with keyboard shortcut hint", () => {
    const rendered = WorkspaceQuickSearch();
    expect(rendered).not.toBeNull();
    const trigger = rendered.props.children[0];
    expect(trigger.props.className).toContain("ws-quick-search-trigger");
    expect(trigger.props["aria-label"]).toContain("Quick search");
  });

  it("does not render the search modal overlay while open is false", () => {
    const rendered = WorkspaceQuickSearch();
    const modalOverlay = rendered.props.children[1];
    expect(modalOverlay).toBeFalsy();
  });
});
