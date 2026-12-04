// Leaves one app, the contracts and the kit's packages the app uses in the
// workspace (the apps' lint config and the frontend's testing kit are among
// them, which an image installs and never builds; the server only the
// backend's), so an image installs only their dependencies, and drops the root's scripts (the builds need their sources,
// the Git hook the repository):
// node pruneWorkspace.js backend
const fs = require("node:fs");

const app = process.argv[2];
const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
manifest.workspaces = [
  app,
  "packages/kitRoutes",
  ...(app === "backend" ? ["packages/kitServer"] : []),
  ...(app === "frontend"
    ? ["packages/kitAngular", "packages/kitAngularTesting"]
    : []),
  "packages/kitEslintConfig",
  "packages/contracts",
];
delete manifest.scripts;
fs.writeFileSync("package.json", JSON.stringify(manifest, null, 2));
