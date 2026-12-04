import { readFile, writeFile } from "node:fs/promises";
import { build } from "esbuild";

const { outputFiles: [script] } = await build({
  entryPoints: ["ui/dice.ts"],
  bundle: true,
  write: false,
  minify: true,
  format: "iife",
  target: "es2022",
});
const template = await readFile("ui/dice.html", "utf8");
const inlineScript = script.text.replace(/<\/script/gi, "<\\/script");
await writeFile("dist/dice.html", template.replace("<!-- APP_SCRIPT -->", () => `<script>${inlineScript}</script>`));
