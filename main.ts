import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const input = process.env.MAKEFUN_INPUT_DIR ?? "/input";
for (const file of readdirSync(input))
{
  const text = readFileSync(join(input, file), "utf8");
  writeFileSync(join(process.env.MAKEFUN_OUTPUT_DIR ?? "/output", file.replace(/in$/, "out")), text && [...text.replace(/\n$/, "")].reverse().join("").split("\n").reverse().join("\n") + "\n");
}