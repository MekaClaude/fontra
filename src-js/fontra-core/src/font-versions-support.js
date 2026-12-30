/**
 * The project identifier of a font in the same folder
 */
export function getSiblingIdentifier(projectIdentifier, relativePath) {
  const index = projectIdentifier.lastIndexOf("/");
  return projectIdentifier.slice(0, index + 1) + relativePath;
}

/**
 * Some things that belong to a font are only on this computer, such as the sketches of a
 * font that was made before these were saved in the font. These
 * have a key that ends with the project identifier.
 */
export function copyLocalData(fromIdentifier, toIdentifier, storage = localStorage) {
  const suffix = "." + fromIdentifier;
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const key of keys) {
    if (!key.endsWith(suffix)) {
      continue;
    }
    const newKey = key.slice(0, -fromIdentifier.length) + toIdentifier;
    try {
      storage.setItem(newKey, storage.getItem(key));
    } catch (error) {
      // The storage is full. The font itself is complete.
      console.log("could not copy local data of the font", key, error);
    }
  }
}

/**
 * Group versions by day: [{ date, age, versions }, ...]. The age is in days.
 */
export function groupByDay(versions, now = new Date()) {
  const startOfDay = (date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const days = [];
  for (const version of versions) {
    const date = startOfDay(new Date(version.timestamp * 1000));
    if (days.at(-1)?.date.getTime() !== date.getTime()) {
      // Round, because days with a clock change don't have 24 hours
      const age = Math.round((startOfDay(now) - date) / (24 * 3600 * 1000));
      days.push({ date, age, versions: [] });
    }
    days.at(-1).versions.push(version);
  }
  return days;
}
