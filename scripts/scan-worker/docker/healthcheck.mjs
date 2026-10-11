import {readFile} from "node:fs/promises";
try {
 const s=JSON.parse(await readFile(process.env.STIMAPULSE_STATUS_FILE,"utf8"));
 if(!Number.isFinite(Date.parse(s.at)) || !Number.isFinite(Date.parse(s.definitionsAt)) || !s.healthy || !s.engine || !s.definitionsAt || Date.now()-Date.parse(s.at)>120000 || Date.now()-Date.parse(s.definitionsAt)>172800000) process.exitCode=1;
} catch {process.exitCode=1;}
