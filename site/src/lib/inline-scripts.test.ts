import assert from 'node:assert/strict';
import test from 'node:test';
import { minifyInlineScripts } from './inline-scripts.ts';

test('inline JavaScript is minified, external and data scripts stay as they are', () => {
  const html = [
    '<script> // comment\n const answer = 40 + 2; console.log(answer); </script>',
    '<script type="module"> const value = 1; console.log(value); </script>',
    '<script src="/app.js"></script>',
    '<script type="application/json">{"answer": 42}</script>',
  ].join('\n');
  const out = minifyInlineScripts(html);
  assert.ok(!out.includes('comment'));
  assert.ok(out.includes('<script>const answer=42;console.log(42);</script>'));
  assert.ok(out.includes('<script type="module">const value=1;console.log(1);</script>'));
  assert.ok(out.includes('<script src="/app.js"></script>'));
  assert.ok(out.includes('<script type="application/json">{"answer": 42}</script>'));
});
