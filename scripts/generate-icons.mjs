import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const RABBIT_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="250" fill="#fff8dc"/>
  <circle cx="256" cy="256" r="220" fill="#79a963"/>
  <ellipse cx="202" cy="150" rx="44" ry="108" fill="#fff"/>
  <ellipse cx="310" cy="150" rx="44" ry="108" fill="#fff"/>
  <circle cx="256" cy="292" r="142" fill="#fff"/>
  <circle cx="208" cy="278" r="13" fill="#35563c"/>
  <circle cx="304" cy="278" r="13" fill="#35563c"/>
  <path d="M241 326 Q256 340 271 326" fill="none" stroke="#ef875d" stroke-width="12" stroke-linecap="round"/>
</svg>`;

export async function generateIcons(outputDirectory = 'public/icons') {
  await mkdir(outputDirectory, { recursive: true });
  await Promise.all([192, 512].map(size =>
    sharp(Buffer.from(RABBIT_ICON_SVG))
      .resize(size, size)
      .png()
      .toFile(join(outputDirectory, `icon-${size}.png`))
  ));
}

const invokedAsScript = process.argv[1]
  && pathToFileURL(process.argv[1]).href === import.meta.url;
if (invokedAsScript) await generateIcons(process.argv[2]);
