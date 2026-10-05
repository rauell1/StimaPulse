import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { backup, restore, prune, verify, readReferenced } from "./blob-backup.mjs";

/** In-memory private store with paging, matching the adapter interface. */
function memoryStore(initial) {
  const objects = new Map(Object.entries(initial).map(([k, v]) => [k, { bytes: Buffer.from(v), contentType: "application/pdf", uploadedAt: new Date("2026-09-29T00:00:00Z"), etag: createHash("md5").update(v).digest("hex") }]));
  return {
    objects,
    async list({ prefix = "", cursor, limit }) {
      const keys = [...objects.keys()].filter(k => k.startsWith(prefix)).sort();
      const start = cursor ? Number(cursor) : 0; const page = keys.slice(start, start + Math.min(limit, 2));
      return { blobs: page.map(pathname => ({ pathname, size: objects.get(pathname).bytes.length, ...objects.get(pathname) })), hasMore: start + 2 < keys.length, cursor: String(start + 2) };
    },
    async download(pathname) { const o = objects.get(pathname); if (!o) throw new Error("download_failed"); return Buffer.from(o.bytes); },
    async exists(pathname) { return objects.has(pathname); },
    async upload(pathname, bytes, contentType) { if (objects.has(pathname)) throw new Error("exists"); objects.set(pathname, { bytes: Buffer.from(bytes), contentType, uploadedAt: new Date(), etag: "new" }); },
  };
}

test("backup, accidental deletion, verified restore; erased objects are never resurrected and are pruned", async () => {
  const dir = await mkdtemp(join(tmpdir(), "blob-backup-"));
  try {
    const store = memoryStore({ "uploads/org-a/u1/a.pdf": "%PDF synthetic A", "uploads/org-a/u1/b.pdf": "%PDF synthetic B", "uploads/org-b/u2/c.pdf": "%PDF synthetic C" });
    assert.deepEqual(await backup(store, dir, { prefix: "uploads/" }), { listed: 3, copied: 3, unchanged: 0, failed: 0 });
    assert.deepEqual(await backup(store, dir, { prefix: "uploads/" }), { listed: 3, copied: 0, unchanged: 3, failed: 0 });

    // Incident: all three objects are deleted. Customer B's account was separately erased,
    // so its key is no longer referenced by the database.
    store.objects.clear();
    const keys = join(dir, "referenced.txt");
    await writeFile(keys, "uploads/org-a/u1/a.pdf\nuploads/org-a/u1/b.pdf\nuploads/org-a/u1/never-backed-up.pdf\n");
    const referenced = await readReferenced(keys);
    const dry = await restore(store, dir, referenced, { dryRun: true });
    assert.equal(dry.wouldRestore, 2); assert.equal(store.objects.size, 0);
    const result = await restore(store, dir, referenced);
    assert.equal(result.restored, 2); assert.equal(result.notReferenced, 1);
    assert.deepEqual(result.missingFromBackup, ["uploads/org-a/u1/never-backed-up.pdf"]);
    assert.equal(store.objects.get("uploads/org-a/u1/a.pdf").bytes.toString(), "%PDF synthetic A");
    assert.equal(store.objects.has("uploads/org-b/u2/c.pdf"), false, "erased data must not be restored");
    assert.equal((await restore(store, dir, referenced)).present, 2, "restore is idempotent");

    assert.deepEqual(await prune(dir, referenced), { removed: 1, kept: 2 });
    assert.equal((await readdir(join(dir, "objects"))).length, 2);
    assert.deepEqual((await verify(dir)).corrupt, []);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("a corrupted backup copy is reported, not restored", async () => {
  const dir = await mkdtemp(join(tmpdir(), "blob-backup-"));
  try {
    const store = memoryStore({ "uploads/x.pdf": "%PDF original" });
    await backup(store, dir);
    const [file] = await readdir(join(dir, "objects"));
    await writeFile(join(dir, "objects", file), "tampered");
    store.objects.clear();
    const result = await restore(store, dir, new Set(["uploads/x.pdf"]));
    assert.deepEqual(result.failed, [{ pathname: "uploads/x.pdf", reason: "backup_corrupt" }]);
    assert.equal(store.objects.size, 0);
    assert.deepEqual((await verify(dir)).corrupt, ["uploads/x.pdf"]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("malformed manifests are rejected without replacing backup history", async()=>{
  const dir=await mkdtemp(join(tmpdir(),"blob-backup-"));
  try { await writeFile(join(dir,"manifest.json"),"{corrupt"); await assert.rejects(backup(memoryStore({}),dir)); }
  finally { await rm(dir,{recursive:true,force:true}); }
});

test("restore rejects an existing object with different bytes",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"blob-backup-"));
  try {
    const store=memoryStore({"uploads/x.pdf":"original"}); await backup(store,dir);
    store.objects.get("uploads/x.pdf").bytes=Buffer.from("changed");
    const result=await restore(store,dir,new Set(["uploads/x.pdf"]));
    assert.equal(result.present,0); assert.equal(result.failed[0].reason,"existing_object_mismatch");
  } finally {await rm(dir,{recursive:true,force:true});}
});
