import { del } from "@vercel/blob";
vi.mock("@vercel/blob", () => ({ del: vi.fn().mockResolvedValue(undefined) }));
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  emailSubscribers,
  waitlistEntries,
  accessInvitations,
  supportTickets,
  teamInvitations,
  organizationMembers,
  organizations,
} from "@/db/schema";

const dbFactory = vi.fn();
vi.mock("@/features/customer-success/availability", () => ({ customerWorkflowsAvailable: async () => true }));
vi.mock("@/db", () => ({ db: dbFactory }));
vi.mock("@/lib/observability/logger", () => ({
  logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));

interface Member {
  authUserId: string;
  role: "owner" | "admin" | "member" | "viewer";
  createdAt: Date;
}

function fakeDatabase(input: {
  role: Member["role"];
  members: Member[];
}) {
  let selectCall = 0;
  const batches: unknown[][] = [];
  const database = {
    select: vi.fn(() => {
      const call = selectCall++;
      return {
        from: vi.fn(() => ({
          where: vi.fn(() =>
            call === 0
              ? Promise.resolve([{ organizationId: "org-1", role: input.role }])
              : call === 1 ? { orderBy: vi.fn(() => Promise.resolve(input.members)) } : Promise.resolve([{ objectKey: "test/private.pdf" }]),
          ),
        })),
      };
    }),
    delete: vi.fn((table: unknown) => ({
      where: vi.fn(() => ({ kind: "delete", table })),
    })),
    update: vi.fn((table: unknown) => ({
      set: vi.fn((values: unknown) => ({
        where: vi.fn(() => ({ kind: "update", table, values })),
      })),
    })),
    execute: vi.fn((query: unknown) => ({ kind: "execute", query, rows:[{phase:"requested"}] })),
    batch: vi.fn(async (operations: unknown[]) => {
      batches.push(operations);
      return [];
    }),
  };
  return { database, batches };
}

const self = {
  authUserId: "user-delete",
  role: "owner" as const,
  createdAt: new Date("2025-01-01T00:00:00Z"),
};

describe("deleteAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(del).mockResolvedValue(undefined);
  });

  it("deletes a sole-member organization", async () => {
    const fake = fakeDatabase({ role: "owner", members: [self] });
    dbFactory.mockReturnValue(fake.database);
    const { deleteAccount } = await import("./service");

    await deleteAccount({ authUserId: self.authUserId, email: "USER@example.com" });

    expect(fake.batches).toHaveLength(2);
    expect(fake.batches[0]).toContainEqual({ kind: "delete", table: organizations });
    expect(fake.batches[1]).toHaveLength(5);
  });

  it("promotes the earliest admin when deleting the last owner", async () => {
    const admin = {
      authUserId: "admin-1",
      role: "admin" as const,
      createdAt: new Date("2025-01-02T00:00:00Z"),
    };
    const member = {
      authUserId: "member-1",
      role: "member" as const,
      createdAt: new Date("2025-01-01T00:00:00Z"),
    };
    const fake = fakeDatabase({ role: "owner", members: [self, member, admin] });
    dbFactory.mockReturnValue(fake.database);
    const { deleteAccount } = await import("./service");

    await deleteAccount({ authUserId: self.authUserId, email: "user@example.com" });

    expect(fake.batches[0]).toContainEqual({
      kind: "update",
      table: organizationMembers,
      values: { role: "owner" },
    });
  });

  it("removes a membership without changing an existing owner", async () => {
    const owner = {
      authUserId: "owner-2",
      role: "owner" as const,
      createdAt: new Date("2024-01-01T00:00:00Z"),
    };
    const fake = fakeDatabase({ role: "member", members: [{ ...self, role: "member" }, owner] });
    dbFactory.mockReturnValue(fake.database);
    const { deleteAccount } = await import("./service");

    await deleteAccount({ authUserId: self.authUserId, email: "user@example.com" });

    expect(fake.batches[0]).toContainEqual({
      kind: "delete",
      table: organizationMembers,
    });
    expect(fake.batches[0].some((item) => (item as { kind?: string }).kind === "update")).toBe(false);
  });

  it("includes subscriber erasure in the app-data batch", async () => {
    const fake = fakeDatabase({ role: "owner", members: [self] });
    dbFactory.mockReturnValue(fake.database);
    const { deleteAccount } = await import("./service");

    await deleteAccount({ authUserId: self.authUserId, email: "user@example.com" });

    expect(fake.batches[0]).toContainEqual({ kind: "delete", table: emailSubscribers });
    expect(fake.batches[0]).toContainEqual({ kind: "delete", table: waitlistEntries });
    expect(fake.batches[0]).toContainEqual({ kind: "delete", table: accessInvitations });
    expect(fake.batches[0]).toContainEqual({ kind: "delete", table: supportTickets });
    expect(fake.batches[0]).toContainEqual({ kind: "delete", table: teamInvitations });
  });
});

it("preserves retryable references while access is fenced when blob erasure fails", async () => {
  const fake = fakeDatabase({ role: "owner", members: [self] });
  dbFactory.mockReturnValue(fake.database);
  vi.mocked(del).mockRejectedValueOnce(new Error("storage unavailable"));
  const { deleteAccount } = await import("./service");
  await expect(deleteAccount({ authUserId: self.authUserId, email: "user@example.com" })).rejects.toThrow("storage unavailable");
  expect(fake.batches).toHaveLength(0);
});

it("resumes provider cleanup without repeating completed app erasure",async()=>{
  const fake=fakeDatabase({role:"owner",members:[self]});
  fake.database.execute.mockImplementation((query:unknown)=>({kind:"execute",query,rows:[{phase:"app_erased"}]}));
  dbFactory.mockReturnValue(fake.database);
  const {deleteAccount}=await import("./service");
  expect(await deleteAccount({authUserId:self.authUserId,email:"user@example.com"})).toEqual({status:"completed"});
  expect(fake.database.select).not.toHaveBeenCalled();
  expect(fake.batches).toHaveLength(1);expect(fake.batches[0]).toHaveLength(5);
});
