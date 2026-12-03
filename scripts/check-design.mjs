// Design guard: fails if UI code uses raw colours or inline styles instead of
// the design tokens in app/globals.css. Runs in CI on every change, so code
// written by people or AI coding tools stays visually consistent.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components"];
const RULES = [
  { re: /#[0-9a-fA-F]{3,8}\b/, why: "raw hex colour: use a token class (e.g. text-brand)" },
  { re: /\b(rgb|rgba|hsl|hsla)\(/, why: "raw colour function: use a token class" },
  { re: /style=\{\{/, why: "inline style: use token classes or a shared component" },
  { re: /\b(bg|text|border)-\[/, why: "arbitrary Tailwind value: add a token instead" },
  { re: /\b(bg|text|border)-(red|blue|green|gray|slate|zinc|yellow|indigo|purple|pink|orange)-\d{2,3}\b/, why: "Tailwind palette colour: use a token class" },
];

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(tsx|jsx)$/.test(name) ? [path] : [];
  });
}

const problems = [];
for (const file of ROOTS.flatMap(files)) {
  readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    for (const rule of RULES) if (rule.re.test(line)) problems.push(`${file}:${i + 1}  ${rule.why}`);
  });
}

if (problems.length) {
  console.error(`Design check failed (${problems.length}):\n` + problems.join("\n"));
  process.exit(1);
}
console.log("Design check passed: UI uses design tokens only.");
