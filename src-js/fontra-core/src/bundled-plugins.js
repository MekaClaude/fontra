// Which of the plug-ins that ship with the application should be switched on?
//
// Each bundled plug-in is enabled once: on the first run, or when an update adds
// it. After that the list belongs to the user, so a plug-in they remove stays
// removed. To tell "new" from "removed", the addresses that were offered before
// are remembered.

// Bundled before the addresses were remembered
const FIRST_BUNDLED_PLUGINS = [
  "cadence-spacer",
  "commonform",
  "control-grid",
  "fontra-tutorials",
  "fontra-umarks",
  "sketch-layer",
  "triangle-guardian",
  "type-design-course",
].map((name) => `/localplugins/${name}/`);

// `seedValue` is what was stored the last time: null on the first run, "1" by
// older versions, or else a JSON list of addresses.
export function getNewBundledPlugins(bundledAddresses, enabledAddresses, seedValue) {
  let offered;
  if (seedValue === null) {
    // First run. If there are plug-ins already, the user has chosen them.
    offered = enabledAddresses.length ? bundledAddresses : [];
  } else {
    try {
      offered = JSON.parse(seedValue);
    } catch {
      // Not something we wrote: treat it like an older version
    }
    if (!Array.isArray(offered)) {
      offered = FIRST_BUNDLED_PLUGINS;
    }
  }
  const known = new Set([...offered, ...enabledAddresses]);
  return {
    newAddresses: bundledAddresses.filter((address) => !known.has(address)),
    seedValue: JSON.stringify([...new Set([...offered, ...bundledAddresses])].sort()),
  };
}
