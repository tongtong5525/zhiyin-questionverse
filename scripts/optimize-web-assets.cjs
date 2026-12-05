/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");

const assetGroups = [
  {
    directory: "public/celestial/planets",
    extensions: new Set([".png"]),
    convert: (image) =>
      image
        .resize({
          width: 1024,
          height: 1024,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 84, alphaQuality: 88, effort: 6 }),
  },
  {
    directory: "public/trea/journey-stage-runtime/assets",
    extensions: new Set([".png"]),
    convert: (image) =>
      image
        .resize({
          width: 1280,
          height: 1280,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 84, alphaQuality: 88, effort: 6 }),
  },
  {
    directory: "public/trea/journey-stage-runtime/assets",
    extensions: new Set([".jpg", ".jpeg"]),
    outputSuffix: "-photo",
    convert: (image) =>
      image
        .rotate()
        .resize({
          width: 1920,
          height: 1080,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 78, effort: 6 }),
  },
  {
    directory: "public/trea/epoch-echo/assets/img",
    extensions: new Set([".png"]),
    convert: (image) =>
      image
        .resize({
          width: 1920,
          height: 1920,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 82, alphaQuality: 88, effort: 6 }),
  },
  {
    directory: "public/trea/epoch-echo/assets/img",
    extensions: new Set([".jpg", ".jpeg"]),
    outputSuffix: "-photo",
    convert: (image) =>
      image
        .rotate()
        .resize({
          width: 1920,
          height: 1920,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 78, effort: 6 }),
  },
  {
    directory: "public/trea/profile-runtime/assets",
    extensions: new Set([".jpg", ".jpeg"]),
    outputSuffix: "-photo",
    convert: (image) =>
      image
        .rotate()
        .resize({
          width: 1920,
          height: 1920,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 80, effort: 6 }),
  },
];

async function main() {
  let sourceBytes = 0;
  let outputBytes = 0;
  let generated = 0;

  for (const group of assetGroups) {
    const directory = path.join(root, group.directory);
    if (!fs.existsSync(directory)) continue;

    const entries = fs
      .readdirSync(directory, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isFile() &&
          group.extensions.has(path.extname(entry.name).toLowerCase()),
      );

    for (const entry of entries) {
      const input = path.join(directory, entry.name);
      const output = path.join(
        directory,
        `${path.basename(entry.name, path.extname(entry.name))}${
          group.outputSuffix ?? ""
        }.webp`,
      );
      await group.convert(sharp(input)).toFile(output);

      sourceBytes += fs.statSync(input).size;
      outputBytes += fs.statSync(output).size;
      generated += 1;
      console.log(
        `${path.relative(root, output)}  ${Math.round(
          fs.statSync(input).size / 1024,
        )} KB -> ${Math.round(fs.statSync(output).size / 1024)} KB`,
      );
    }
  }

  const savedPercent =
    sourceBytes > 0 ? ((1 - outputBytes / sourceBytes) * 100).toFixed(1) : "0";
  console.log(
    `Generated ${generated} WebP assets: ${(sourceBytes / 1024 / 1024).toFixed(
      2,
    )} MB -> ${(outputBytes / 1024 / 1024).toFixed(
      2,
    )} MB (${savedPercent}% smaller)`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
