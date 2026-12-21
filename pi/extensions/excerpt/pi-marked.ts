// Test helper: the marked that pi-tui re-exports, loaded from the pi on PATH as
// test-support/typecheck.sh does, since Pi's packages only resolve inside Pi.
// No index.ts or .test.ts suffix, so neither Pi nor node --test loads it alone.

import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Token } from "@earendil-works/pi-tui";

type MarkedClass = new () => { lexer(src: string): Token[]; parse(src: string, options: { async: false }): string };

export async function piMarked(): Promise<MarkedClass> {
  const bin = realpathSync(execFileSync("sh", ["-c", "command -v pi"], { encoding: "utf8" }).trim());
  const path = join(dirname(dirname(bin)), "lib/node_modules/pi-monorepo/node_modules/marked/lib/marked.esm.js");
  const { Marked } = await import(pathToFileURL(path).href);
  return Marked;
}
