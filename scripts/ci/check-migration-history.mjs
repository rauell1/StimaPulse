import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
export function changedMigrationFiles(base,cwd=process.cwd()) {
  if(base!=='origin/main' && !/^[a-f0-9]{40}$/.test(base)) throw new Error('Invalid base revision');
  const run=args=>execFileSync('git',args,{cwd});
  const files=run(['ls-tree','-r','--name-only',base,'--','drizzle']).toString().trim().split('\n').filter(f=>/^drizzle\/\d{4}_.+\.sql$/.test(f));
  return files.filter(file=>{
    try{return !readFileSync(`${cwd}/${file}`).equals(run(['show',`${base}:${file}`]));}catch{return true;}
  });
}
if(process.argv[1]?.endsWith('check-migration-history.mjs')) {
  const arg=process.argv[2];const base=!arg || /^0+$/.test(arg)?'origin/main':arg;
  try {
    const changed=changedMigrationFiles(base);
    if(changed.length) {console.error('Applied migration files were changed or removed:',changed.join(', '));process.exitCode=1;}
    else console.log('Historical migration SQL is unchanged.');
  }catch {console.error('Cannot verify migration history. Fetch the base revision and retry.');process.exitCode=1;}
}
