import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

let installed = false;

/**
 * Point fontconfig at the bundled TTFs before sharp/librsvg draws SVG text.
 * Imported for its side effect from the server render modules, ahead of sharp.
 * `fonts/fonts.conf` is the committed template. The process loads a generated
 * file with an absolute font directory so it does not depend on the working
 * directory. `FONTCONFIG_FILE` is that absolute path.
 */
export function installBundledFonts(): string {
  const fontsDir = resolve(process.cwd(), "fonts");
  const committed = resolve(fontsDir, "fonts.conf");
  const cacheDir = resolve(process.cwd(), ".cache/fontconfig");
  mkdirSync(cacheDir, { recursive: true });
  const generated = resolve(cacheDir, "fonts.conf");
  if (!installed) {
    const conf = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <!-- Absolute copy of ${committed} -->
  <dir>${fontsDir}</dir>
  <cachedir>${cacheDir}</cachedir>
</fontconfig>
`;
    writeFileSync(generated, conf);
    process.env.FONTCONFIG_FILE = generated;
    installed = true;
  }
  return process.env.FONTCONFIG_FILE || generated;
}

installBundledFonts();
