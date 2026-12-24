// Browsers keep the app's files for a while. This puts a fingerprint of each file in index.html, so a changed
// file is always fetched again and old and new files never mix. Run `npm run stamp` after changing any .mjs file or app.css.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

const dir = __dirname, page = path.join(dir, "index.html");
const tag = file => createHash("sha256").update(fs.readFileSync(path.join(dir, file))).digest("hex").slice(0, 10);

function stamped() {
  const modules = fs.readdirSync(dir).filter(f => f.endsWith(".mjs")).sort();
  const imports = Object.fromEntries(modules.map(f => [`./${f}`, `./${f}?v=${tag(f)}`]));
  return fs.readFileSync(page, "utf8")
    .replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify({ imports })}</script>`)
    .replace(/app\.css(\?v=\w+)?"/, `app.css?v=${tag("app.css")}"`)
    .replace(/src="app\.mjs(\?v=\w+)?"/, `src="app.mjs?v=${tag("app.mjs")}"`);
}
if (require.main === module) fs.writeFileSync(page, stamped());
module.exports = { stamped, page };
