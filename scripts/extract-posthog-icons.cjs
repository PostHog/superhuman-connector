// Prints the @posthog/icons SVGs used by connector/icons.ts, from a posthog checkout:
//   node scripts/extract-posthog-icons.cjs ../posthog > /tmp/posthog-icons.json

const path = require("path");
const root = process.argv[2];
const icons = require(path.join(root, "node_modules/.pnpm/@posthog+icons@0.40.0_react-dom@18.3.1_react@18.3.1__react@18.3.1/node_modules/@posthog/icons"));
const React = require(path.join(root, "node_modules/.pnpm/@posthog+icons@0.40.0_react-dom@18.3.1_react@18.3.1__react@18.3.1/node_modules/react"));
const { renderToStaticMarkup } = require(path.join(root, "node_modules/.pnpm/@posthog+icons@0.40.0_react-dom@18.3.1_react@18.3.1__react@18.3.1/node_modules/react-dom/server"));
const names = ["IconGraph","IconDashboard","IconToggle","IconFlask","IconRewindPlay","IconPerson","IconMessage","IconPeople","IconWarning","IconNotebook"];
const out = {};
for (const n of names) {
  if (!icons[n]) { console.error("missing", n); continue; }
  out[n] = renderToStaticMarkup(React.createElement(icons[n]));
}
console.log(JSON.stringify(out, null, 1));
