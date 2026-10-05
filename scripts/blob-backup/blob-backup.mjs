/**
 * Vercel Blob has no built-in versioning or point-in-time restore, and a Neon
 * database restore does not recover deleted objects. This tool keeps an
 * owner-controlled, content-addressed copy of private objects and restores them.
 *
 *   node scripts/blob-backup/blob-backup.mjs backup  --dir <backupDir> [--prefix uploads/]
 *   node scripts/blob-backup/blob-backup.mjs restore --dir <backupDir> --referenced <keys.txt> [--dry-run]
 *   node scripts/blob-backup/blob-backup.mjs prune   --dir <backupDir> --referenced <keys.txt>
 *   node scripts/blob-backup/blob-backup.mjs verify  --dir <backupDir>
 *
 * BLOB_READ_WRITE_TOKEN must be supplied in the environment by the owner; it is
 * never written to the backup. <keys.txt> lists object keys the database still
 * references (uploaded_assets.object_key WHERE deleted_at IS NULL, plus report and
 * water-document keys). Restore and prune use it so erased data is never resurrected
 * and backup copies of erased data are removed.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, rm, access, readdir, rename } from "node:fs/promises";
import { join } from "node:path";

const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const exists = path => access(path).then(() => true, () => false);

async function readManifest(dir, allowNew = false) {
  let raw;
  try { raw = await readFile(join(dir, "manifest.json"), "utf8"); }
  catch (error) { if (allowNew && error.code === "ENOENT") return { version: 1, objects: {} }; throw error; }
  const manifest=JSON.parse(raw);
  if(manifest.version!==1 || !manifest.objects || typeof manifest.objects!=="object" || Array.isArray(manifest.objects)) throw new Error("invalid_manifest");
  for(const entry of Object.values(manifest.objects)) {
    if(!entry || !/^[a-f0-9]{64}$/.test(entry.sha256) || !Number.isSafeInteger(entry.size) || entry.size<0) throw new Error("invalid_manifest_entry");
  }
  return manifest;
}
async function writeManifest(dir, manifest) {
  const temp=join(dir, `manifest.${process.pid}.${Date.now()}.tmp`);
  await writeFile(temp, JSON.stringify(manifest, null, 2), {mode:0o600});
  await rename(temp,join(dir,"manifest.json"));
}
export async function readReferenced(file) {
  return new Set((await readFile(file, "utf8")).split(/\r?\n/).map(line => line.trim()).filter(Boolean));
}

/** Copies every object not already held (by pathname + content hash). */
export async function backup(client, dir, { prefix, now = () => new Date() } = {}) {
  await mkdir(join(dir, "objects"), { recursive: true, mode: 0o700 });
  const manifest = await readManifest(dir, true);
  const stats = { listed: 0, copied: 0, unchanged: 0, failed: 0 };
  let cursor;
  do {
    const page = await client.list({ prefix, cursor, limit: 1000 });
    for (const blob of page.blobs) {
      stats.listed++;
      const held = manifest.objects[blob.pathname];
      if (held && held.size === blob.size && held.etag === blob.etag && await exists(join(dir, "objects", held.sha256))) { stats.unchanged++; continue; }
      try {
        const bytes = await client.download(blob.pathname);
        if (bytes.length !== blob.size) throw new Error("size_mismatch");
        const digest = sha256(bytes);
        await writeFile(join(dir, "objects", digest), bytes, {mode:0o600});
        manifest.objects[blob.pathname] = { sha256: digest, size: blob.size, etag: blob.etag, contentType: blob.contentType ?? "application/octet-stream", uploadedAt: new Date(blob.uploadedAt).toISOString(), backedUpAt: now().toISOString() };
        stats.copied++;
      } catch { stats.failed++; }
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  manifest.lastBackupAt = now().toISOString();
  if (!stats.failed) manifest.lastCompleteBackupAt = manifest.lastBackupAt;
  await writeManifest(dir, manifest);
  return stats;
}

/** Restores missing referenced objects to their original pathname and verifies the round trip. */
export async function restore(client, dir, referenced, { dryRun = false } = {}) {
  const manifest = await readManifest(dir);
  const stats = { present: 0, restored: 0, wouldRestore: 0, notReferenced: 0, missingFromBackup: [], failed: [] };
  for (const [pathname, entry] of Object.entries(manifest.objects)) {
    if (!referenced.has(pathname)) { stats.notReferenced++; continue; }
    if (await client.exists(pathname)) {
      try { if(sha256(await client.download(pathname))!==entry.sha256) throw new Error("existing_object_mismatch"); stats.present++; }
      catch(error) { stats.failed.push({pathname,reason:error.message}); }
      continue;
    }
    if (dryRun) { stats.wouldRestore++; continue; }
    try {
      const bytes = await readFile(join(dir, "objects", entry.sha256));
      if (sha256(bytes) !== entry.sha256) throw new Error("backup_corrupt");
      await client.upload(pathname, bytes, entry.contentType);
      if (sha256(await client.download(pathname)) !== entry.sha256) throw new Error("verify_failed");
      stats.restored++;
    } catch (error) { stats.failed.push({ pathname, reason: error.message }); }
  }
  for (const pathname of referenced) if (!manifest.objects[pathname]) stats.missingFromBackup.push(pathname);
  return stats;
}

/** Removes backup copies of objects the application no longer references (erasure, retention). */
export async function prune(dir, referenced) {
  const manifest = await readManifest(dir);
  let removed = 0;
  for (const pathname of Object.keys(manifest.objects)) {
    if (!referenced.has(pathname)) { delete manifest.objects[pathname]; removed++; }
  }
  const live = new Set(Object.values(manifest.objects).map(entry => entry.sha256));
  for (const file of await readdir(join(dir, "objects")).catch(() => [])) {
    if (!live.has(file)) await rm(join(dir, "objects", file), { force: true });
  }
  await writeManifest(dir, manifest);
  return { removed, kept: live.size };
}

export async function verify(dir) {
  const manifest = await readManifest(dir);
  const corrupt = [];
  for (const [pathname, entry] of Object.entries(manifest.objects)) {
    const path = join(dir, "objects", entry.sha256);
    if (!await exists(path) || sha256(await readFile(path)) !== entry.sha256) corrupt.push(pathname);
  }
  return { objects: Object.keys(manifest.objects).length, corrupt, lastBackupAt: manifest.lastBackupAt ?? null, lastCompleteBackupAt: manifest.lastCompleteBackupAt ?? null };
}

/** Adapter over @vercel/blob for private stores. */
export async function vercelClient() {
  const blob = await import("@vercel/blob");
  return {
    list: options => blob.list(options),
    async download(pathname) {
      const result = await blob.get(pathname, { access: "private", useCache: false });
      if (!result || result.statusCode !== 200) throw new Error("download_failed");
      return Buffer.from(await new Response(result.stream).arrayBuffer());
    },
    async exists(pathname) {
      try { await blob.head(pathname); return true; }
      catch (error) { if (error instanceof blob.BlobNotFoundError) return false; throw error; }
    },
    upload: (pathname, bytes, contentType) => blob.put(pathname, bytes, { access: "private", contentType, addRandomSuffix: false, allowOverwrite: false }),
  };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());
if (isMain) {
  const [command, ...rest] = process.argv.slice(2);
  const arg = name => { const index = rest.indexOf(`--${name}`); return index >= 0 ? rest[index + 1] : undefined; };
  const dir = arg("dir");
  if (!dir || !["backup", "restore", "prune", "verify"].includes(command)) {
    console.error("Usage: blob-backup.mjs <backup|restore|prune|verify> --dir <backupDir> [--prefix p] [--referenced keys.txt] [--dry-run]");
    process.exit(2);
  }
  const started = Date.now();
  let result;
  if (command === "verify") result = await verify(dir);
  else if (command === "prune") result = await prune(dir, await readReferenced(arg("referenced")));
  else {
    if (!process.env.BLOB_READ_WRITE_TOKEN) { console.error("BLOB_READ_WRITE_TOKEN is required"); process.exit(2); }
    const client = await vercelClient();
    result = command === "backup" ? await backup(client, dir, { prefix: arg("prefix") })
      : await restore(client, dir, await readReferenced(arg("referenced")), { dryRun: rest.includes("--dry-run") });
  }
  console.log(JSON.stringify({ command, elapsedMs: Date.now() - started, ...result }, null, 2));
  const failed = result.failed && (Array.isArray(result.failed) ? result.failed.length : result.failed);
  process.exit(failed || result.corrupt?.length || result.missingFromBackup?.length ? 1 : 0);
}
