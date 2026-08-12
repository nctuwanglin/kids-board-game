import { copyFile, cp, mkdir, readdir } from 'node:fs/promises';

const outputEntries = await readdir('dist', { withFileTypes: true });

await mkdir('dist/client', { recursive: true });
for (const entry of outputEntries) {
  if (['client', 'server', '.openai'].includes(entry.name)) continue;
  await cp(`dist/${entry.name}`, `dist/client/${entry.name}`, { recursive: true });
}

await mkdir('dist/server', { recursive: true });
await mkdir('dist/.openai', { recursive: true });
await copyFile('worker/index.js', 'dist/server/index.js');
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
