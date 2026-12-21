// Test helper: this repo has no node_modules, so tests load marked from the pi
// install on PATH (pi-tui depends on it), the way test-support/typecheck.sh finds
// Pi's packages. Not named .test.ts, so node --test doesn't run it on its own.

import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Token } from "@earendil-works/pi-tui";

type MarkedClass = new () => { lexer(src: string): Token[]; parse(src: string, options: { async: false }): string };

export async function testMarked(): Promise<MarkedClass> {
  const bin = realpathSync(execFileSync("sh", ["-c", "command -v pi"], { encoding: "utf8" }).trim());
  const path = join(dirname(dirname(bin)), "lib/node_modules/pi-monorepo/node_modules/marked/lib/marked.esm.js");
  const { Marked } = await import(pathToFileURL(path).href);
  return Marked;
}
