// Helpers for inspecting and compressing kerning data.
//
// A kerning table (as stored under font.kerning[kernTag]) has the shape:
// { sourceIdentifiers, groupsSide1, groupsSide2, values }
// where groupsSide1 holds left-side groups and groupsSide2 right-side groups.
// Pair keys in values are glyph names or "@GroupName".

export const KERN_PAIR_KIND_GROUP = "group";
export const KERN_PAIR_KIND_GROUP_GLYPH = "group-glyph";
export const KERN_PAIR_KIND_EXCEPTION = "exception";
export const KERN_PAIR_KIND_GLYPH = "glyph";

// The pairs the kerning lookup falls back to when the given pair is missing:
// the same pair with either side replaced by the glyph's kerning group. These
// are the pairs the given entry overrides.
export function getFallbackPairNames(kerningController, leftName, rightName) {
  const leftGroup = !leftName.startsWith("@")
    ? kerningController.leftPairGroupMapping?.[leftName]
    : undefined;
  const rightGroup = !rightName.startsWith("@")
    ? kerningController.rightPairGroupMapping?.[rightName]
    : undefined;
  const pairs = [];
  if (rightGroup) {
    pairs.push([leftName, "@" + rightGroup]);
  }
  if (leftGroup) {
    pairs.push(["@" + leftGroup, rightName]);
  }
  if (leftGroup && rightGroup) {
    pairs.push(["@" + leftGroup, "@" + rightGroup]);
  }
  return pairs;
}

// A pair is an exception when it overrides a more general pair, that is, when
// one of its fallback pairs actually exists in the kerning data. A glyph pair
// between two grouped glyphs that has no group pair to override is mere
// glyph kerning, not an exception.
export function isKerningExceptionPair(kerningController, leftName, rightName) {
  const values = kerningController.kernData?.values || {};
  return getFallbackPairNames(kerningController, leftName, rightName).some(
    ([left, right]) => !!values[left]?.[right]
  );
}

// Classify a pair entry. An "exception" is an explicit glyph-glyph pair that
// overrides the kerning of the group(s) the glyphs belong to.
export function classifyKerningPair(kerningController, leftName, rightName) {
  const leftIsGroup = leftName.startsWith("@");
  const rightIsGroup = rightName.startsWith("@");
  if (leftIsGroup && rightIsGroup) {
    return KERN_PAIR_KIND_GROUP;
  }
  if (leftIsGroup || rightIsGroup) {
    return KERN_PAIR_KIND_GROUP_GLYPH;
  }
  return isKerningExceptionPair(kerningController, leftName, rightName)
    ? KERN_PAIR_KIND_EXCEPTION
    : KERN_PAIR_KIND_GLYPH;
}

// Compress glyph-glyph pairs into group pairs where possible.
//
// A glyph pair (A, V) can be folded into the pair (@LeftGroup, @RightGroup)
// when both glyphs belong to groups and its values do not conflict with the
// existing group pair or with other pairs folded into the same group pair.
// Conflicting pairs are left untouched. Mutates kernData.values in place and
// returns { compressed, skipped, groupPairs }.
export function compressKerningData(kernData, leftMapping, rightMapping) {
  const values = kernData.values || {};
  const candidates = new Map();

  for (const [leftName, rightPairs] of Object.entries(values)) {
    if (leftName.startsWith("@")) {
      continue;
    }
    const leftGroup = leftMapping[leftName];
    if (!leftGroup) {
      continue;
    }
    for (const [rightName, sourceValues] of Object.entries(rightPairs)) {
      if (rightName.startsWith("@") || !sourceValues) {
        continue;
      }
      const rightGroup = rightMapping[rightName];
      if (!rightGroup) {
        continue;
      }
      const groupLeftName = "@" + leftGroup;
      const groupRightName = "@" + rightGroup;
      const key = groupLeftName + "\u0000" + groupRightName;
      if (!candidates.has(key)) {
        candidates.set(key, {
          groupLeftName,
          groupRightName,
          pairs: [],
        });
      }
      candidates.get(key).pairs.push({ leftName, rightName, sourceValues });
    }
  }

  let compressed = 0;
  let skipped = 0;
  const groupPairs = [];

  for (const { groupLeftName, groupRightName, pairs } of candidates.values()) {
    const existing = values[groupLeftName]?.[groupRightName];
    let length = kernData.sourceIdentifiers?.length || 0;
    for (const sourceValues of [existing, ...pairs.map((p) => p.sourceValues)]) {
      if (sourceValues && sourceValues.length > length) {
        length = sourceValues.length;
      }
    }
    const merged = Array(length).fill(null);
    if (existing) {
      for (let i = 0; i < existing.length; i++) {
        if (existing[i] != null) {
          merged[i] = existing[i];
        }
      }
    }

    const accepted = [];
    for (const pair of pairs) {
      let conflict = false;
      for (let i = 0; i < pair.sourceValues.length; i++) {
        const value = pair.sourceValues[i];
        if (value != null && merged[i] != null && merged[i] !== value) {
          conflict = true;
          break;
        }
      }
      if (conflict) {
        skipped++;
        continue;
      }
      for (let i = 0; i < pair.sourceValues.length; i++) {
        if (pair.sourceValues[i] != null) {
          merged[i] = pair.sourceValues[i];
        }
      }
      accepted.push(pair);
    }

    if (!accepted.length) {
      continue;
    }

    for (const { leftName, rightName } of accepted) {
      delete values[leftName][rightName];
      if (!Object.keys(values[leftName]).length) {
        delete values[leftName];
      }
    }

    if (!values[groupLeftName]) {
      values[groupLeftName] = {};
    }
    values[groupLeftName][groupRightName] = merged;
    compressed += accepted.length;
    groupPairs.push([groupLeftName, groupRightName]);
  }

  return { compressed, skipped, groupPairs };
}

// List the pairs that involve the given glyph and override a more general
// pair, as [leftName, rightName] tuples.
export function listGlyphKerningExceptionPairs(kerningController, glyphName) {
  const values = kerningController.kernData?.values || {};
  const result = [];
  for (const [leftName, rightPairs] of Object.entries(values)) {
    for (const [rightName, sourceValues] of Object.entries(rightPairs)) {
      if (!sourceValues) {
        continue;
      }
      if (leftName !== glyphName && rightName !== glyphName) {
        continue;
      }
      if (isKerningExceptionPair(kerningController, leftName, rightName)) {
        result.push([leftName, rightName]);
      }
    }
  }
  return result;
}

// Collect a flat list of pair entries from the kerning controller, annotated
// with their kind, for display in the kerning manager.
export function listKerningPairs(kerningController) {
  const values = kerningController.kernData?.values || {};
  const result = [];
  for (const [leftName, rightPairs] of Object.entries(values)) {
    for (const [rightName, sourceValues] of Object.entries(rightPairs)) {
      if (!sourceValues) {
        continue;
      }
      result.push({
        leftName,
        rightName,
        sourceValues,
        kind: classifyKerningPair(kerningController, leftName, rightName),
      });
    }
  }
  result.sort((a, b) => {
    const leftCompare = a.leftName.localeCompare(b.leftName);
    return leftCompare || a.rightName.localeCompare(b.rightName);
  });
  return result;
}
