import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
const code=ts.transpileModule(fs.readFileSync('lib/history-wall-href.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText;
const {historyWallHref}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
assert.equal(historyWallHref('association:251069','Elite'),'/results/history/association%3A251069?division=Elite');
assert.equal(historyWallHref('web:ce1382d9-1e1f-4697-8fe4-6a1a347d91eb','Friendship'),'/tournaments/ce1382d9-1e1f-4697-8fe4-6a1a347d91eb/competition?tab=standings');
assert.equal(historyWallHref('unsafe/path'),'/results/history/unsafe%2Fpath');
console.log('Wall navigation: historical source, live Event standings and path encoding passed');
