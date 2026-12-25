// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { execFileSync } from 'node:child_process';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { Buffer } from 'node:buffer';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { tmpdir } from 'node:os';
// @ts-expect-error Vitest provides Node APIs while the application tsconfig omits Node globals.
import { join } from 'node:path';
import sharp from 'sharp';

const EXPECTED_RABBIT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="250" fill="#fff8dc"/>
  <circle cx="256" cy="256" r="220" fill="#79a963"/>
  <ellipse cx="202" cy="150" rx="44" ry="108" fill="#fff"/>
  <ellipse cx="310" cy="150" rx="44" ry="108" fill="#fff"/>
  <circle cx="256" cy="292" r="142" fill="#fff"/>
  <circle cx="208" cy="278" r="13" fill="#35563c"/>
  <circle cx="304" cy="278" r="13" fill="#35563c"/>
  <path d="M241 326 Q256 340 271 326" fill="none" stroke="#ef875d" stroke-width="12" stroke-linecap="round"/>
</svg>`;

it('generates exact rabbit pixels in a disposable output directory', async () => {
  const outputDirectory = await mkdtemp(join(tmpdir(), 'qiqi-icons-'));
  try {
    // @ts-expect-error The production generator is an ESM script without a declaration file.
    const { generateIcons } = await import('../../scripts/generate-icons.mjs');
    expect(generateIcons).toBeTypeOf('function');
    await generateIcons(outputDirectory);

    for (const size of [192, 512]) {
      const actual = await sharp(join(outputDirectory, `icon-${size}.png`)).raw().toBuffer();
      const expected = await sharp(Buffer.from(EXPECTED_RABBIT_SVG))
        .resize(size, size)
        .png()
        .raw()
        .toBuffer();
      expect(actual.equals(expected)).toBe(true);
    }
  } finally {
    await rm(outputDirectory, { recursive: true, force: true });
  }
});

it('builds a production offline app shell from the tracked production icons', async () => {
  execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });

  for (const size of [192, 512]) {
    const built = await sharp(`dist/icons/icon-${size}.png`).metadata();
    expect(built).toMatchObject({ format: 'png', width: size, height: size });
  }

  const manifest = JSON.parse(await readFile('dist/manifest.webmanifest', 'utf8'));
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

  const distFiles = await readdir('dist');
  expect(distFiles).toContain('sw.js');
  expect(distFiles.some((file: string) => /^workbox-.+\.js$/.test(file))).toBe(true);
  const serviceWorker = await readFile('dist/sw.js', 'utf8');
  expect(serviceWorker).toContain('index.html');
  expect(serviceWorker).toContain('icons/icon-192.png');
  expect(serviceWorker).toContain('icons/icon-512.png');
  expect(serviceWorker).toContain('createHandlerBoundToURL("/index.html")');

  const registrationAsset = (await readdir('dist/assets'))
    .find((file: string) => file.startsWith('virtual_pwa-register-'));
  expect(registrationAsset).toBeDefined();
  expect(await readFile(join('dist/assets', registrationAsset!), 'utf8'))
    .toContain('onNeedReload');

  const applicationAsset = (await readdir('dist/assets'))
    .find((file: string) => /^index-.+\.js$/.test(file));
  expect(applicationAsset).toBeDefined();
  const applicationBundle = await readFile(join('dist/assets', applicationAsset!), 'utf8');
  expect(applicationBundle)
    .toMatch(/onNeedReload:\(\)=>\{[^}]*onUpdatePrepared\(\)\}/);

  expect(await readFile('dist/client/index.html', 'utf8')).toContain('<div id="root"></div>');
  expect(JSON.parse(await readFile('dist/client/manifest.webmanifest', 'utf8')))
    .toMatchObject({ short_name: '棋棋森林' });
  expect(await readFile('dist/server/index.js', 'utf8')).toContain('env.ASSETS.fetch');
}, 30_000);
