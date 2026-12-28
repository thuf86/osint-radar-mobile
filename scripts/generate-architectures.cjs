// Gera src/services/architectures.ts com os formatos que a llama.rn instalada sabe abrir. Rode após atualizar a llama.rn.
const fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../node_modules/llama.rn/vendor/llama.cpp/src/llama-arch.cpp'), 'utf8');
const names = [...src.matchAll(/\{\s*LLM_ARCH_[A-Z0-9_]+,\s+"([a-z0-9_.-]+)"/g)].map((m) => m[1]).filter((n) => n !== 'clip');
fs.writeFileSync(path.join(__dirname, '../src/services/architectures.ts'), `/** Arquiteturas aceitas pela llama.rn. Gerado por scripts/generate-architectures.cjs. */
export const ARCHITECTURES = new Set('${names.join(' ')}'.split(' '));
`);
console.log(names.length);
