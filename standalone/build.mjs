// FreightLife standalone client build (Render): bundles the same
// client source with Bun, aliasing the Muse SDK surface to local
// shims. Output: client/dist (served by standalone/server.mjs).
import tailwind from "bun-plugin-tailwind";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");

// Binary assets (Brendon model + voice barks) ship in the repo as
// base64 text (*.b64) so the whole package is UTF-8; decode them
// back to real files before bundling. No-op when the binaries are
// already present and no .b64 files exist.
function decodeBase64Assets(dir) {
  if (!existsSync(dir)) return 0;
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) count += decodeBase64Assets(path);
    else if (entry.name.endsWith(".b64")) {
      const target = path.slice(0, -4);
      const bytes = Buffer.from(
        readFileSync(path, "utf8").replace(/\s+/g, ""), "base64");
      writeFileSync(target, bytes);
      count += 1;
    }
  }
  return count;
}
const decoded = decodeBase64Assets(join(root, "client/src/assets"));
if (decoded > 0) console.log(`Decoded ${decoded} base64 assets`);

const shimPlugin = {
  name: "freightlife-sdk-shims",
  setup(build) {
    // The Muse build runs actionFields as a Bun macro; standalone
    // uses the runtime shim instead, so strip the macro attribute.
    build.onLoad({ filter: /App\.tsx$/ }, async (args) => {
      const text = await Bun.file(args.path).text();
      return {
        contents: text.replace(' with { type: "macro" }', ""),
        loader: "tsx",
      };
    });
    build.onResolve({ filter: /^@hatch\/space-sdk\/client$/ }, () => ({
      path: join(root, "standalone/sdk-shim.ts"),
    }));
    build.onResolve({ filter: /^@hatch\/space-sdk\/fields$/ }, () => ({
      path: join(root, "standalone/fields-shim.ts"),
    }));
  },
};

const result = await Bun.build({
  entrypoints: [join(root, "client/index.html")],
  outdir: join(root, "client/dist"),
  minify: true,
  target: "browser",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [shimPlugin, tailwind],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
console.log(`FreightLife client built: ${result.outputs.length} files`);
