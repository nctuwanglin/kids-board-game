// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { execFileSync } from 'node:child_process';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';

it('generates the fixed rabbit PNGs and a production offline app shell', async () => {
  execFileSync('node', ['scripts/generate-icons.mjs'], { stdio: 'pipe' });
  execFileSync('npm', ['run', 'build'], { stdio: 'pipe' });

  for (const size of [192, 512]) {
    const source = await sharp(`public/icons/icon-${size}.png`).metadata();
    const built = await sharp(`dist/icons/icon-${size}.png`).metadata();
    expect(source).toMatchObject({ format: 'png', width: size, height: size });
    expect(built).toMatchObject({ format: 'png', width: size, height: size });
  }

  const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'));
  expect(manifest).toMatchObject({
    name: '棋棋森林：幼兒棋藝遊戲',
    short_name: '棋棋森林',
    start_url: '/',
    display: 'standalone',
    theme_color: '#35563c',
    background_color: '#fff8dc',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  });

  const distFiles = readdirSync('dist');
  expect(distFiles).toContain('sw.js');
  expect(distFiles.some((file: string) => /^workbox-.+\.js$/.test(file))).toBe(true);
  const serviceWorker = readFileSync('dist/sw.js', 'utf8');
  expect(serviceWorker).toContain('index.html');
  expect(serviceWorker).toContain('icons/icon-192.png');
  expect(serviceWorker).toContain('icons/icon-512.png');
  expect(serviceWorker).toContain('createHandlerBoundToURL("/index.html")');
}, 30_000);
