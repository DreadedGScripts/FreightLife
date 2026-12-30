// FreightLife standalone client build (Render): bundles the same
// client source with Bun, aliasing the Muse SDK surface to local
// shims. Output: client/dist (served by standalone/server.mjs).
import tailwind from "bun-plugin-tailwind";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");

// Build stamp for Settings ("<date> · <short commit>"), injected as
// __FREIGHTLIFE_BUILD__ so the live site names the exact deployed
// push. Render sets RENDER_GIT_COMMIT at build time; fall back to
// the local checkout's HEAD, then to the date alone.
function buildStamp() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Detroit",
    year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const part = (t) => parts.find((p) => p.type === t)?.value ?? "";
  const date = `${part("year")}-${part("month")}-${part("day")}`;
  let commit = (process.env.RENDER_GIT_COMMIT || "").trim();
  if (!commit) {
    try {
      commit = execSync("git rev-parse HEAD", { cwd: root, encoding: "utf8" }).trim();
    } catch { commit = ""; }
  }
  return commit ? `${date} · ${commit.slice(0, 7)}` : date;
}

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
  define: {
    "process.env.NODE_ENV": '"production"',
    __FREIGHTLIFE_BUILD__: JSON.stringify(buildStamp()),
  },
  plugins: [shimPlugin, tailwind],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
// share image at a stable URL for og:image / twitter:image
copyFileSync(join(root, "client/src/assets/share.webp"),
  join(root, "client/dist/share.webp"));
console.log(`FreightLife client built: ${result.outputs.length} files`);
