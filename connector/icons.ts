/**
 * Card icons: PostHog's own product icons, so a card is recognisable at a glance as an insight,
 * a flag, a survey, ... Glyphs are copied from @posthog/icons (0.40.0), the set the PostHog app
 * uses for these types in its project tree (frontend/src/layout/panel-layout/ProjectTree/
 * defaultTree.tsx), in each product's light-theme color (--color-product-*-light), on the brand
 * off-white tile. Regenerate with scripts/extract-posthog-icons.cjs when the icon set changes.
 */
import { base64Ascii } from "./posthog-api";

export type IconKind =
  | "insight"
  | "dashboard"
  | "flag"
  | "experiment"
  | "recording"
  | "person"
  | "survey"
  | "cohort"
  | "error"
  | "notebook";

const ICONS: Record<IconKind, { color: string; svg: string }> = {
  // IconGraph from @posthog/icons; color: --color-product-product-analytics-light
  insight: { color: "#2F80FA", svg: "<path d=\"M11 3.001a1.5 1.5 0 0 0-1.5 1.5v15a1.5 1.5 0 0 0 1.5 1.5h2a1.5 1.5 0 0 0 1.5-1.5v-15a1.5 1.5 0 0 0-1.5-1.5h-2Zm-6.5 10a1.5 1.5 0 0 0-1.5 1.5v5a1.5 1.5 0 0 0 1.5 1.5h2a1.5 1.5 0 0 0 1.5-1.5v-5a1.5 1.5 0 0 0-1.5-1.5h-2Zm11.5-3.5a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5v-10Z\"></path>" },
  // IconDashboard from @posthog/icons; color: --color-product-dashboards-light
  dashboard: { color: "#FF8B07", svg: "<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M17.657 7.343a8 8 0 0 0-11.62 10.99 1 1 0 0 1-1.49 1.334C1.028 15.74 1.156 9.702 4.929 5.93c3.905-3.905 10.237-3.905 14.142 0 3.773 3.773 3.9 9.811.382 13.738a1 1 0 0 1-1.49-1.334 8 8 0 0 0-.306-10.99Zm-9.365 1.95a1 1 0 0 1 1.414 0l3 3a1 1 0 1 1-1.415 1.414l-3-3a1 1 0 0 1 0-1.414Z\"></path>" },
  // IconToggle from @posthog/icons; color: --color-product-feature-flags-light
  flag: { color: "#30ABC6", svg: "<g clip-path=\"url(#ph-flag/toggle__a)\"><path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M1.5 11.75A5.75 5.75 0 0 1 7.25 6h10.5a5.75 5.75 0 0 1 5.75 5.75v.5A5.75 5.75 0 0 1 17.75 18H7.25a5.75 5.75 0 0 1-5.75-5.75v-.5Zm16-4.25a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z\"></path></g><defs><clipPath id=\"ph-flag/toggle__a\"><path d=\"M0 0h24v24H0z\"></path></clipPath></defs>" },
  // IconFlask from @posthog/icons; color: --color-product-experiments-light
  experiment: { color: "#B62AD9", svg: "<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M7 6.75A.75.75 0 0 1 7.75 6h8.5a.75.75 0 0 1 0 1.5H16v3.233a31.851 31.851 0 0 0 .885 1.006c.322.358.665.738.995 1.132.72.86 1.434 1.842 1.83 2.948.18.505.29 1.04.29 1.597A4.584 4.584 0 0 1 15.416 22H8.584A4.584 4.584 0 0 1 4 17.416c0-.558.11-1.092.29-1.597.396-1.106 1.11-2.089 1.83-2.948.33-.394.673-.774.995-1.132l.093-.104c.287-.317.553-.616.792-.902V7.5h-.25A.75.75 0 0 1 7 6.75Zm2.5.75v3.763l-.164.206c-.31.386-.662.78-1.013 1.17l-.091.101c-.325.361-.65.722-.962 1.095-.345.41-.66.82-.928 1.234l.098-.015c.895-.137 2.053-.275 2.99-.25 1.137.03 2 .302 2.774.545l.021.007c.779.245 1.469.46 2.384.484.797.02 1.846-.1 2.725-.234.211-.032.41-.065.59-.095-.313-.566-.728-1.12-1.194-1.676-.312-.373-.637-.734-.962-1.095l-.091-.101c-.351-.39-.703-.784-1.013-1.17l-.164-.206V7.5h-5Z\"></path><path d=\"M11 4a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm4-1.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z\"></path>" },
  // IconRewindPlay from @posthog/icons; color: --color-product-session-replay-light
  recording: { color: "#EBA212", svg: "<g clip-path=\"url(#ph-recording/rewind__a)\"><path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M13 .857a.863.863 0 0 0-.46-.776.758.758 0 0 0-.852.118l-2.4 2.143A.883.883 0 0 0 9 3c0 .254.105.496.288.658l2.4 2.143c.238.213.57.26.851.118A.863.863 0 0 0 13 5.143V4.062A8.001 8.001 0 0 1 12 20 8 8 0 0 1 5.777 6.972a1 1 0 0 0-1.554-1.258A9.962 9.962 0 0 0 2 12c0 5.523 4.477 10 10 10s10-4.477 10-10c0-5.185-3.947-9.449-9-9.95V.856ZM9 8.703c0-.547.611-.884 1.09-.6l5.564 3.297a.693.693 0 0 1 0 1.2l-5.565 3.297c-.478.284-1.089-.053-1.089-.6V8.703Z\"></path></g><defs><clipPath id=\"ph-recording/rewind__a\"><path d=\"M0 0h24v24H0z\"></path></clipPath></defs>" },
  // IconPerson from @posthog/icons; color: --color-product-cohorts-light (the app colors persons like cohorts)
  person: { color: "#0D9488", svg: "<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M12 3.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm-4.5 3a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM12 14c-3.418 0-5.905 2.253-6.597 5.33a.103.103 0 0 0 0 .052c.004.013.011.03.027.048.033.037.091.07.168.07h12.804a.223.223 0 0 0 .168-.07.103.103 0 0 0 .027-.1C17.905 16.253 15.417 14 12 14Zm-8.06 5.001C4.773 15.294 7.827 12.5 12 12.5s7.227 2.794 8.06 6.501C20.31 20.112 19.4 21 18.402 21H5.598c-.998 0-1.908-.888-1.658-1.999Z\"></path>" },
  // IconMessage from @posthog/icons; color: --color-product-surveys-light
  survey: { color: "#F35454", svg: "<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M4.409 5.366C6.273 3.806 8.899 3 12 3s5.727.805 7.591 2.366C21.471 6.941 22.5 9.223 22.5 12s-1.03 5.059-2.909 6.634C17.727 20.194 15.101 21 12 21c-1.693 0-3.57-.162-5.234-.922a6.967 6.967 0 0 1-1.223.568c-.941.328-2.282.548-3.615-.086a.75.75 0 0 1-.277-1.129c1.443-1.912 1.015-3.08.997-3.13l-.006-.014-.008-.019-.012-.028a22.19 22.19 0 0 1-.608-1.665c-.25-.782-.514-1.78-.514-2.575 0-2.777 1.03-5.059 2.909-6.634Zm1.864 13.249a.75.75 0 0 1 .795-.06c1.426.754 3.17.945 4.932.945 2.857 0 5.106-.742 6.628-2.016C20.133 16.222 21 14.379 21 12c0-2.38-.867-4.223-2.372-5.484C17.106 5.242 14.857 4.5 12 4.5s-5.106.742-6.628 2.016C3.867 7.777 3 9.62 3 12c0 .542.196 1.346.443 2.12.239.749.496 1.38.564 1.545l.002.004c.007.017.03.071.047.116.157.427.468 1.776-.618 3.663.56.06 1.117-.046 1.611-.219a5.462 5.462 0 0 0 1.212-.606l.012-.008Zm.001-.001Z\"></path><path d=\"M7.5 12.5a.5.5 0 1 1 0-1 .5.5 0 0 1 0 1Zm4.5 0a.5.5 0 1 1 0-1 .5.5 0 0 1 0 1Zm4.5 0a.5.5 0 1 1 0-1 .5.5 0 0 1 0 1Z\"></path><path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M7.5 13a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm4.5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm4.5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm-9-.5a.5.5 0 1 1 0-1 .5.5 0 0 1 0 1Zm4.5 0a.5.5 0 1 1 0-1 .5.5 0 0 1 0 1Zm4-.5a.5.5 0 1 0 1 0 .5.5 0 0 0-1 0Z\"></path>" },
  // IconPeople from @posthog/icons; color: --color-product-cohorts-light
  cohort: { color: "#0D9488", svg: "<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M7.5 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM3.5 7a4 4 0 1 1 8 0 4 4 0 0 1-8 0Zm13-2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm-4 2.5a4 4 0 1 1 8 0 4 4 0 0 1-8 0Zm6.692 7.268c-1.381-.87-3.024-1-4.48-.395a.75.75 0 0 1-.575-1.385 6.342 6.342 0 0 1 5.855.511c1.796 1.133 3.171 3.188 3.628 6.067.17 1.073-.698 1.934-1.693 1.934H16.75a.75.75 0 0 1 0-1.5h5.177a.23.23 0 0 0 .172-.072.145.145 0 0 0 .04-.127c-.4-2.52-1.571-4.165-2.947-5.033ZM7.429 13.5c-2.384 0-4.934 1.811-5.567 5.798a.149.149 0 0 0 .04.13.228.228 0 0 0 .171.072h10.711c.073 0 .133-.03.17-.073a.149.149 0 0 0 .041-.129c-.633-3.987-3.183-5.798-5.566-5.798Zm0-1.5c3.243 0 6.319 2.476 7.047 7.063.17 1.07-.694 1.937-1.692 1.937H2.073c-.998 0-1.862-.867-1.692-1.937C1.109 14.476 4.185 12 7.429 12Z\"></path>" },
  // IconWarning from @posthog/icons; color: --color-product-error-tracking-light
  error: { color: "#D39418", svg: "<path fill-rule=\"evenodd\" d=\"M12.216 3.602a.25.25 0 0 0-.432 0L3.28 18.124a.25.25 0 0 0 .216.376h17.01a.25.25 0 0 0 .216-.376L12.216 3.602Zm-1.726-.758a1.75 1.75 0 0 1 3.02 0l8.505 14.522C22.7 18.532 21.857 20 20.505 20H3.495c-1.352 0-2.194-1.468-1.51-2.634L10.49 2.844ZM12 9a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 12 9Z\" clip-rule=\"evenodd\"></path><path d=\"M13 15.75a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z\"></path>" },
  // IconNotebook from @posthog/icons; color: --color-product-notebooks-light
  notebook: { color: "#EF4444", svg: "<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M3.5 4.25C3.5 3.2835 4.2835 2.5 5.25 2.5H18.75C19.7165 2.5 20.5 3.2835 20.5 4.25V19.75C20.5 20.7165 19.7165 21.5 18.75 21.5H5.25C4.2835 21.5 3.5 20.7165 3.5 19.75V16.5H3.25C2.83579 16.5 2.5 16.1642 2.5 15.75C2.5 15.3358 2.83579 15 3.25 15H3.5V12.75H3.25C2.83579 12.75 2.5 12.4142 2.5 12C2.5 11.5858 2.83579 11.25 3.25 11.25H3.5V9H3.25C2.83579 9 2.5 8.66421 2.5 8.25C2.5 7.83579 2.83579 7.5 3.25 7.5H3.5V4.25ZM5 9H5.25C5.66421 9 6 8.66421 6 8.25C6 7.83579 5.66421 7.5 5.25 7.5H5V4.25C5 4.11193 5.11193 4 5.25 4H18.75C18.8881 4 19 4.11193 19 4.25V19.75C19 19.8881 18.8881 20 18.75 20H5.25C5.11193 20 5 19.8881 5 19.75V16.5H5.25C5.66421 16.5 6 16.1642 6 15.75C6 15.3358 5.66421 15 5.25 15H5V12.75H5.25C5.66421 12.75 6 12.4142 6 12C6 11.5858 5.66421 11.25 5.25 11.25H5V9ZM9 8.25C9 7.83579 9.33579 7.5 9.75 7.5H14.25C14.6642 7.5 15 7.83579 15 8.25C15 8.66421 14.6642 9 14.25 9H9.75C9.33579 9 9 8.66421 9 8.25ZM9 12C9 11.5858 9.33579 11.25 9.75 11.25H12.25C12.6642 11.25 13 11.5858 13 12C13 12.4142 12.6642 12.75 12.25 12.75H9.75C9.33579 12.75 9 12.4142 9 12Z\"></path>" },
};

const cache = new Map<IconKind, string>();

export function icon(kind: IconKind): string {
  const cached = cache.get(kind);
  if (cached) {
    return cached;
  }
  const { color, svg } = ICONS[kind];
  const tile =
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">` +
    `<rect width="120" height="120" rx="24" fill="#F4F3EE"/>` +
    `<svg x="28" y="28" width="64" height="64" viewBox="0 0 24 24" fill="${color}" color="${color}">${svg}</svg>` +
    `</svg>`;
  const uri = `data:image/svg+xml;base64,${base64Ascii(tile)}`;
  cache.set(kind, uri);
  return uri;
}
