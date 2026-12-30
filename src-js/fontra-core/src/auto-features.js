// Generate OpenType feature code from glyph-name suffixes.
//
// This is the JS mirror of fontra/workflow/auto_features.py, used by the
// OpenType feature code panel in Font Info. Keep both implementations in sync.

export const AUTO_FEATURE_MARKER = "# Automatic Features";

// Marker used by earlier versions of this generator. Still recognized, but
// only at the top level, so it cannot clash with in-block kerning markers.
const LEGACY_AUTO_FEATURE_MARKERS = ["# Automatic Code"];

// Characters that can appear in a glyph name that is interpolated into
// feature code unquoted. feaLib rejects names that start with a digit or
// contain whitespace, ; # { } ( ) , quotes or non-ASCII characters.
const FEA_GLYPH_NAME_RE = /^[A-Za-z_][A-Za-z0-9_.:+-]*$/;

const SUFFIX_ALIASES = {
  sc: "smcp",
  smcp: "smcp",
  c2sc: "c2sc",
  onum: "onum",
  osf: "onum",
  lnum: "lnum",
  lf: "lnum",
  tnum: "tnum",
  tf: "tnum",
  pnum: "pnum",
  prop: "pnum",
  frac: "frac",
  numr: "numr",
  dnom: "dnom",
  sups: "sups",
  subs: "subs",
  ordn: "ordn",
  case: "case",
  zero: "zero",
  salt: "salt",
  dlig: "dlig",
  liga: "liga",
};

const CANONICAL_ORDER = [
  "liga",
  "dlig",
  "smcp",
  "c2sc",
  "onum",
  "lnum",
  "tnum",
  "pnum",
  "frac",
  "numr",
  "dnom",
  "sups",
  "subs",
  "ordn",
  "case",
  "zero",
  "salt",
];

const SS_RE = /^ss(\d{2})$/;
const CV_RE = /^cv(\d{2})$/;

function featureOrder(featureTag) {
  const canonicalIndex = CANONICAL_ORDER.indexOf(featureTag);
  if (canonicalIndex >= 0) {
    return [0, canonicalIndex, featureTag];
  }
  if (SS_RE.test(featureTag)) {
    return [1, parseInt(featureTag.slice(2), 10), featureTag];
  }
  if (CV_RE.test(featureTag)) {
    return [2, parseInt(featureTag.slice(2), 10), featureTag];
  }
  return [3, 0, featureTag];
}

function compareTuples(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isValidGlyphName(glyphName) {
  return (
    !!glyphName &&
    !glyphName.startsWith(".") &&
    !glyphName.startsWith("_") &&
    FEA_GLYPH_NAME_RE.test(glyphName)
  );
}

function splitSuffix(glyphName) {
  const dotIndex = glyphName.lastIndexOf(".");
  if (dotIndex < 0) {
    return [glyphName, null];
  }
  return [glyphName.slice(0, dotIndex), glyphName.slice(dotIndex + 1)];
}

function isUpperCodePoint(codePoint) {
  return codePoint >= 0x41 && codePoint <= 0x5a;
}

function isLowerCodePoint(codePoint) {
  return codePoint >= 0x61 && codePoint <= 0x7a;
}

export function generateAutoFeatures(glyphMap) {
  const singleSubs = new Map();
  const ligatures = new Map();

  const seenSingleSubs = new Set();
  const seenLigatures = new Set();

  const addSingleSub = (featureTag, baseName, glyphName) => {
    const key = featureTag + "\u0000" + baseName;
    if (seenSingleSubs.has(key)) {
      return;
    }
    seenSingleSubs.add(key);
    if (!singleSubs.has(featureTag)) {
      singleSubs.set(featureTag, []);
    }
    singleSubs.get(featureTag).push([baseName, glyphName]);
  };

  const addLigature = (featureTag, parts, glyphName) => {
    const key = featureTag + "\u0000" + parts.join("\u0000");
    if (seenLigatures.has(key)) {
      return;
    }
    seenLigatures.add(key);
    if (!ligatures.has(featureTag)) {
      ligatures.set(featureTag, []);
    }
    ligatures.get(featureTag).push([parts, glyphName]);
  };

  // Sort the glyph names so that when two names describe the same
  // substitution (e.g. "a.sc" and "a.smcp"), a deterministic one wins.
  for (const glyphName of Object.keys(glyphMap).sort()) {
    if (!isValidGlyphName(glyphName)) {
      continue;
    }

    const [baseName, suffix] = splitSuffix(glyphName);

    if (suffix === null || suffix === "liga" || suffix === "dlig") {
      // Glyphs-style ligature: f_i, f_f_i, ...
      const ligatureBase = suffix !== null ? baseName : glyphName;
      if (ligatureBase.includes("_")) {
        const parts = ligatureBase.split("_");
        if (
          parts.length >= 2 &&
          parts.every(
            (part) =>
              Object.prototype.hasOwnProperty.call(glyphMap, part) &&
              isValidGlyphName(part)
          )
        ) {
          addLigature(suffix || "liga", parts, glyphName);
          continue;
        }
      }
      if (suffix === null) {
        continue;
      }
    }

    let featureTag = SUFFIX_ALIASES[suffix];
    if (!featureTag) {
      if (SS_RE.test(suffix) || CV_RE.test(suffix)) {
        featureTag = suffix;
      } else {
        continue;
      }
    }

    if (
      !isValidGlyphName(baseName) ||
      !Object.prototype.hasOwnProperty.call(glyphMap, baseName) ||
      baseName === glyphName
    ) {
      continue;
    }

    if (suffix === "sc") {
      const codePoints = glyphMap[baseName] || [];
      if (codePoints.length) {
        const isUpper = codePoints.some(isUpperCodePoint);
        const isLower = codePoints.some(isLowerCodePoint);
        featureTag = isUpper && !isLower ? "c2sc" : "smcp";
      } else {
        featureTag = /^\p{Lu}/u.test(baseName) ? "c2sc" : "smcp";
      }
    }

    addSingleSub(featureTag, baseName, glyphName);
  }

  const featureTags = [...new Set([...singleSubs.keys(), ...ligatures.keys()])];
  featureTags.sort((a, b) => compareTuples(featureOrder(a), featureOrder(b)));

  if (!featureTags.length) {
    return "";
  }

  const blocks = [];
  for (const featureTag of featureTags) {
    const lines = [];
    const ligatureRules = (ligatures.get(featureTag) || []).slice();
    ligatureRules.sort((a, b) =>
      compareTuples(a[0].concat([a[1]]), b[0].concat([b[1]]))
    );
    for (const [parts, glyphName] of ligatureRules) {
      lines.push(`    sub ${parts.join(" ")} by ${glyphName};`);
    }
    const singleRules = (singleSubs.get(featureTag) || []).slice();
    singleRules.sort((a, b) =>
      compareStrings(a[0] + "\u0000" + a[1], b[0] + "\u0000" + b[1])
    );
    for (const [baseName, glyphName] of singleRules) {
      lines.push(`    sub ${baseName} by ${glyphName};`);
    }
    blocks.push(`feature ${featureTag} {\n${lines.join("\n")}\n} ${featureTag};`);
  }

  return blocks.join("\n\n") + "\n";
}

// Return the index of the top-level auto-features marker, or -1.
//
// Markers inside a feature block, such as the `# Automatic Code` insertion
// points Fontra uses in `feature kern` and `feature curs`, are ignored: they
// mark where generated kerning code goes, not the end of the user's code.
export function findAutoFeatureMarkerIndex(lines) {
  let depth = 0;
  let legacyMarkerIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (depth === 0) {
      const stripped = line.trim();
      if (stripped === AUTO_FEATURE_MARKER) {
        return i;
      }
      if (legacyMarkerIndex < 0 && LEGACY_AUTO_FEATURE_MARKERS.includes(stripped)) {
        legacyMarkerIndex = i;
      }
    }
    const code = line.split("#", 1)[0];
    depth += countChar(code, "{") - countChar(code, "}");
    if (depth < 0) {
      depth = 0;
    }
  }
  return legacyMarkerIndex;
}

function countChar(text, char) {
  let count = 0;
  for (const item of text) {
    if (item === char) {
      count += 1;
    }
  }
  return count;
}

export function applyAutoFeatures(existingText, generatedText) {
  generatedText = generatedText.trim();
  if (!generatedText) {
    // Nothing to generate: leave the existing text alone rather than
    // deleting everything below the marker.
    return existingText;
  }

  const lines = existingText.split(/\r\n|\r|\n/);
  const markerIndex = findAutoFeatureMarkerIndex(lines);

  const prefix = (markerIndex >= 0 ? lines.slice(0, markerIndex) : lines)
    .join("\n")
    .replace(/\s+$/, "");

  const parts = [];
  if (prefix) {
    parts.push(prefix);
  }
  parts.push(AUTO_FEATURE_MARKER);
  parts.push(generatedText);
  return parts.join("\n\n") + "\n";
}

export function extractAutoFeatures(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const markerIndex = findAutoFeatureMarkerIndex(lines);
  if (markerIndex < 0) {
    return "";
  }
  return lines
    .slice(markerIndex + 1)
    .join("\n")
    .trim();
}
