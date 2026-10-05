import { neon } from "@neondatabase/serverless";
import { writeFile } from "node:fs/promises";
async function main() {
const url=process.env.DATABASE_URL_UNPOOLED;
const destination=process.argv[2];
if(!url || !destination) throw new Error('DATABASE_URL_UNPOOLED and an output filename are required');
const sql=neon(url);
const rows=await sql`SELECT a.object_key FROM uploaded_assets a JOIN organizations o ON o.id=a.organization_id WHERE a.deleted_at IS NULL AND o.deleted_at IS NULL
 UNION SELECT r.object_key FROM generated_reports r JOIN organizations o ON o.id=r.organization_id WHERE r.object_key IS NOT NULL AND o.deleted_at IS NULL
 UNION SELECT d.object_key FROM water_asset_documents d JOIN organizations o ON o.id=d.organization_id WHERE o.deleted_at IS NULL`;
await writeFile(destination,rows.map(r=>String(r.object_key)).sort().join('\n')+'\n',{mode:0o600});
console.log(`Exported ${rows.length} active private-object references. Keep the file private.`);

}
main().catch(()=>{console.error("Reference export failed; verify connection and output path.");process.exitCode=1;});
