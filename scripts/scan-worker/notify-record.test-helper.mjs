// Test stand-in for the Windows notifier: appends "<state> <message>" to a file.
import { appendFileSync } from "node:fs";
const [file, state, message] = process.argv.slice(2);
appendFileSync(file, `${state} ${message}\n`);
