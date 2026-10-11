import { randomUUID, createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { backup, restore, verify, vercelClient } from "./blob-backup.mjs";
/** Deletes only the unique probe this invocation creates. Never touches uploads. */
export async function restoreDrill(client) {
  const prefix=`recovery-drills/${randomUUID()}/`; const key=`${prefix}probe.txt`;
  const bytes=Buffer.from(`StimaPulse disposable restore probe ${randomUUID()}`);
  const dir=await mkdtemp(join(tmpdir(),"stimapulse-restore-")); const started=Date.now();
  let uploaded=false;
  try {
    if(await client.exists(key)) throw new Error("probe_already_exists");
    await client.upload(key,bytes,"text/plain"); uploaded=true;
    const copy=await backup(client,dir,{prefix});
    if(copy.failed || copy.copied!==1 || (await verify(dir)).corrupt.length) throw new Error("probe_backup_failed");
    await client.remove(key);
    const restored=await restore(client,dir,new Set([key]));
    if(restored.restored!==1 || restored.failed.length || !Buffer.from(await client.download(key)).equals(bytes)) throw new Error("probe_restore_failed");
    return {status:"verified",elapsedMs:Date.now()-started,sha256:createHash("sha256").update(bytes).digest("hex"),scope:"one disposable probe"};
  } finally {
    try { if(uploaded) await client.remove(key); } finally { await rm(dir,{recursive:true,force:true}); }
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(!process.argv.includes("--confirm-disposable-only") || !process.env.BLOB_READ_WRITE_TOKEN) { console.error("Set BLOB_READ_WRITE_TOKEN and pass --confirm-disposable-only. Only a newly created probe is deleted."); process.exitCode=2; }
  else { try { const client=await vercelClient(); const {del}=await import("@vercel/blob"); console.log(JSON.stringify(await restoreDrill({...client,remove:key=>del(key)}))); } catch { console.error("Restore drill failed. Check provider access and rerun; no customer objects were selected."); process.exitCode=1; } }
}
