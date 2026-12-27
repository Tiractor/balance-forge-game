/**
 * Генерация исходников графики для Capacitor/Android из public/icon.svg:
 *  - resources/icon-only.png (1024×1024) — иконка приложения;
 *  - resources/splash.png (2732×2732, фон #0D141C) — заставка;
 *  - resources/splash-dark.png — та же заставка для тёмной темы.
 * Далее: pnpm exec capacitor-assets generate --android
 */
import { mkdir, readFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile("public/icon.svg");
await mkdir("resources", { recursive: true });

await sharp(svg, { density: 512 }).resize(1024, 1024).png().toFile("resources/icon-only.png");

const splashSize = 2732;
const iconSize = 768;
const iconBuffer = await sharp(svg, { density: 512 }).resize(iconSize, iconSize).png().toBuffer();
const offset = Math.round((splashSize - iconSize) / 2);

for (const file of ["resources/splash.png", "resources/splash-dark.png"]) {
  await sharp({
    create: {
      width: splashSize,
      height: splashSize,
      channels: 4,
      background: { r: 13, g: 20, b: 28, alpha: 1 },
    },
  })
    .composite([{ input: iconBuffer, left: offset, top: offset }])
    .png()
    .toFile(file);
}

console.log(
  "Ресурсы сгенерированы: resources/icon-only.png, resources/splash.png, resources/splash-dark.png",
);
