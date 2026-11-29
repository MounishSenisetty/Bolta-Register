import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Vercel runs api/*.ts as ES modules: every relative *runtime* import they load (directly or through src/lib)
// must end in .js, or the function crashes with ERR_MODULE_NOT_FOUND in production while working locally.
// Type-only imports are erased when compiled, so they are skipped.
const RUNTIME_IMPORT = /^\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/gm;

function check(file: string, seen: Set<string>, bad: string[]) {
  if (seen.has(file)) return;
  seen.add(file);
  for (const [, spec] of readFileSync(file, 'utf8').matchAll(RUNTIME_IMPORT)) {
    if (!spec.endsWith('.js')) { bad.push(`${file}: '${spec}'`); continue; }
    const target = resolve(dirname(file), spec.replace(/\.js$/, '.ts'));
    if (!existsSync(target)) { bad.push(`${file}: '${spec}' (no such file)`); continue; }
    check(target, seen, bad);
  }
}

describe('server function imports', () => {
  it.each(['api/extract.ts', 'api/tts.ts'])('%s: every relative runtime import ends in .js', (entry) => {
    const bad: string[] = [];
    check(resolve(entry), new Set(), bad);
    expect(bad).toEqual([]);
  });
});
