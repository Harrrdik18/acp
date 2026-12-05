// Guardrail: only services/ (which go through lib/access/visibility.ts) may
// query Doubt or Answer. Fails if a route or anything else does it directly.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..", "src");
const allowed = [`services${sep}`, `lib${sep}access${sep}`];
const pattern = /\b(prisma|tx|db)\.(doubt|answer|answerVote)\./;

const offenders = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".ts")) {
      const rel = relative(root, p);
      if (allowed.some((a) => rel.startsWith(a))) continue;
      readFileSync(p, "utf8")
        .split("\n")
        .forEach((line, i) => pattern.test(line) && offenders.push(`${rel}:${i + 1}: ${line.trim()}`));
    }
  }
};
walk(root);

if (offenders.length) {
  console.error("Direct Doubt/Answer queries outside services/ (bypasses visibility rules):\n" + offenders.join("\n"));
  process.exit(1);
}
console.log("check-access: OK — all Doubt/Answer access goes through services/");
