// Builds an inline browser script from a typed module in src/lib. The module exports pure functions for unit tests
// and a start function the script calls; its top level has no side effects, so tests can import it in Node.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const dir = path.resolve(process.cwd(), 'src', 'lib');
const cache = new Map<string, string>();

export function inlineScript(fileName: string, call: string): string {
  const key = `${fileName}\0${call}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const source = fs.readFileSync(path.join(dir, fileName), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true },
  });
  const code = outputText.replace(/^export (?=(?:async )?(?:function|const|let|var|class)\b)/gm, '').trim();
  const script = `(() => {\n${code}\n${call};\n})();`;
  cache.set(key, script);
  return script;
}
