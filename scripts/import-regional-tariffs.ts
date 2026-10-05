import { readFile } from "node:fs/promises";
import { z } from "zod";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { and,eq,isNull,inArray } from "drizzle-orm";
import { tariffProfiles,organizationMembers,organizations,auditEvents } from "../src/db/schema";
import { reviewedTariffProfileSchema } from "../src/domain/tariffs";
async function main() {
  const flag=(name:string)=>process.argv.slice(2).find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3);
  const file=flag('file'),approver=flag('approver'),organizationId=z.string().uuid().parse(flag('organization'));
  if(!file || !approver) throw new Error('Usage: --file=tariffs.json --organization=<uuid> --approver=<authUserId>');
  const url=process.env.DATABASE_URL_UNPOOLED;
  if(!url) throw new Error('DATABASE_URL_UNPOOLED required');
  const database=drizzle(neon(url));
  const reviewers=await database.select({id:organizations.id}).from(organizationMembers).innerJoin(organizations,eq(organizations.id,organizationMembers.organizationId))
    .where(and(eq(organizations.id,organizationId),eq(organizationMembers.authUserId,approver),inArray(organizationMembers.role,['owner','admin']),isNull(organizations.deletedAt))).limit(1);
  if(!reviewers.length) throw new Error('Reviewer must be an active organization owner/admin');
  const profiles=z.array(reviewedTariffProfileSchema).min(1).max(100).parse(JSON.parse(await readFile(file,'utf8')));
  const today=new Date().toISOString().slice(0,10);
  for(const p of profiles) if(p.lastReviewed>today || Date.now()-Date.parse(p.lastReviewed)>90*86400_000 || p.effectiveFrom>today || !p.effectiveTo || p.effectiveTo<today) throw new Error('Tariff requires a current review and bounded effective dates');
  await database.batch(profiles.flatMap(p=>[
    database.insert(tariffProfiles).values({organizationId,name:p.slug,version:p.version,currency:p.currency,structure:{...p.structure,evidence:{sourceUrl:p.sourceUrl,reviewedBy:approver,reviewedAt:p.lastReviewed,effectiveTo:p.effectiveTo}},effectiveFrom:p.effectiveFrom,source:p.sourceTitle,lastReviewed:p.lastReviewed}),
    database.insert(auditEvents).values({organizationId,authUserId:approver,action:'tariff.import',subjectType:'tariff_profile',metadata:{slug:p.slug,version:p.version,sourceUrl:p.sourceUrl}})
   ]) as unknown as Parameters<typeof database.batch>[0]);
  console.log(`Persisted ${profiles.length} immutable tariff versions. Existing scenarios are unchanged.`);
}
main().catch(()=>{console.error('Tariff import failed. Verify input, reviewer, connection and unique version.');process.exitCode=1;});
