#!/usr/bin/env node
// Pushes listing/listing.json to the Superhuman Store / Go listing via
// `plugins settings update`. The CLI shows a diff and asks before writing.
//
//   npm run listing:connector            # interactive confirm
//   npm run listing:connector -- --yes   # non-interactive
//   npm run listing:connector -- --skip-images   # text fields only
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const which = process.argv[2];
if (!["connector", "agent"].includes(which)) {
  console.error("usage: apply-listing.mjs connector|agent [--yes]");
  process.exit(2);
}
const listing = JSON.parse(readFileSync("listing/listing.json", "utf8"))[which];
// Superhuman Store rules (Go Development Guide, "Publish to the Store").
const problems = [];
if (listing.name.length > 30) problems.push("name is over 30 characters");
if (/coda|grammarly|superhuman|\bagent\b/i.test(listing.name)) problems.push("name uses a reserved word");
if (listing.tagline.length > 140) problems.push("tagline is over 140 characters");
if (/\bbest\b/i.test(listing.tagline)) problems.push('tagline makes a "best" claim');
const words = listing.description.replace(/\]\([^)]*\)/g, "]").split(/\s+/).filter(Boolean).length;
if (words < 30 || words > 80) problems.push(`description is ${words} words (recommended 30-80)`);
if (problems.length) {
  console.error(`Listing for ${which} breaks Store rules:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
if (!existsSync(`${which}/.coda-pack.json`)) {
  console.error(`${which}/.coda-pack.json missing: run \`npx plugins create pack.ts\` in ${which}/ first.`);
  process.exit(1);
}

const args = ["plugins", "settings", "update", "pack.ts"];
for (const key of ["name", "tagline", "description", "supportEmail", "termsOfServiceUrl", "privacyPolicyUrl"]) {
  if (listing[key]) args.push(`--${key}`, listing[key]);
}
if (listing.entrypoints?.length) args.push("--entrypoints", ...listing.entrypoints);
// --skip-images: SDK 1.22.0's image upload fails polling the mutation status
// ("The given request ID is not valid."). Upload icon/images in the pack's Listing tab instead.
const skipImages = process.argv.includes("--skip-images");
if (listing.icon && !skipImages) args.push("--icon", resolve(listing.icon));
if (listing.images?.length && !skipImages) args.push("--images", ...listing.images.map((p) => resolve(p)));
if (process.argv.includes("--yes")) args.push("--yes");

const res = spawnSync("npx", args, { cwd: which, stdio: "inherit" });
process.exit(res.status ?? 1);
