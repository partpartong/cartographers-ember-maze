// Cartographer's Ember — make.fun entrypoint (Node 22, standard library only).
// Copies the playable game/ tree and screenshots/ into the output directory,
// then writes dossier.json with the official vendor builder so the scorer's
// rebuild matches byte for byte. Deterministic: same input, same dossier.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

function copyTreeIntoOutput(sourceName: string): void {
  const source = join(repoRoot, sourceName);
  const destination = join(outputDir, sourceName);
  if (!existsSync(source)) {
    throw new Error(`Missing ${sourceName}/ next to main.ts — cannot build the entry.`);
  }
  rmSync(destination, { recursive: true, force: true });
  cpSync(source, destination, { recursive: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTreeIntoOutput("game");
  copyTreeIntoOutput("screenshots");
  const dossier = buildDossier(outputDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
  });
  writeFileSync(join(outputDir, "dossier.json"), dossier);
  console.log(`Cartographer's Ember: game/, screenshots/ and dossier.json written to ${outputDir}`);
}

main();
