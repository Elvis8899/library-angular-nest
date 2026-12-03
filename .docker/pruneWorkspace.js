// Leaves one app, the contracts and the kit's packages in the workspace (the
// apps' lint config is one, which an image installs and never builds), so an
// image installs only their dependencies, and drops the root's scripts (the
// builds need their sources, the Git hook the repository):
// node pruneWorkspace.js backend
const fs = require("node:fs");

const app = process.argv[2];
const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
manifest.workspaces = [
  app,
  "packages/kitRoutes",
  "packages/kitEslintConfig",
  "packages/contracts",
];
delete manifest.scripts;
fs.writeFileSync("package.json", JSON.stringify(manifest, null, 2));
