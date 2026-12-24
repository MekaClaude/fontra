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
// Folding pairs into (@LeftGroup, @RightGroup) must never change the kerning of
// any glyph pair: a group pair applies to *all* members of both groups, also to
// the ones that had no kerning. So we only fold when every member pair keeps
// its effective value, either via the group pair or via an exception that stays
// in place. Mutates kernData.values in place and returns
// { compressed, skipped, groupPairs }.
export function compressKerningData(kernData, leftMapping, rightMapping) {
  const values = kernData.values || {};
  const leftMembers = collectGroupMembers(leftMapping);
  const rightMembers = collectGroupMembers(rightMapping);
  const candidates = new Map();

  for (const [leftName, rightPairs] of Object.entries(values)) {
    const leftGroup = !leftName.startsWith("@") && leftMapping[leftName];
    if (!leftGroup) {
      continue;
    }
    for (const [rightName, sourceValues] of Object.entries(rightPairs)) {
      const rightGroup = !rightName.startsWith("@") && rightMapping[rightName];
      if (!rightGroup || !sourceValues) {
        continue;
      }
      const key = JSON.stringify([leftGroup, rightGroup]);
      if (!candidates.has(key)) {
        candidates.set(key, { leftGroup, rightGroup });
      }
    }
  }

  let compressed = 0;
  let skipped = 0;
  const groupPairs = [];

  for (const { leftGroup, rightGroup } of candidates.values()) {
    const groupLeftName = "@" + leftGroup;
    const groupRightName = "@" + rightGroup;
    const existing = values[groupLeftName]?.[groupRightName];

    let length = kernData.sourceIdentifiers?.length || 0;
    const memberPairs = [];
    for (const leftName of leftMembers.get(leftGroup)) {
      for (const rightName of rightMembers.get(rightGroup)) {
        const explicit = values[leftName]?.[rightName];
        const fallbacks = [
          values[leftName]?.[groupRightName],
          values[groupLeftName]?.[rightName],
        ];
        for (const sourceValues of [explicit, ...fallbacks, existing]) {
          length = Math.max(length, sourceValues?.length || 0);
        }
        memberPairs.push({ leftName, rightName, explicit, fallbacks });
      }
    }
    for (const pair of memberPairs) {
      const { explicit, fallbacks } = pair;
      pair.effective = resolveSourceValues([explicit, ...fallbacks, existing], length);
    }
    const explicitPairs = memberPairs.filter((pair) => pair.explicit);

    // Keep the existing group pair if that folds just as many pairs
    let best = { groupValues: existing, foldable: [] };
    for (const groupValues of [existing, mostCommonEffectiveValues(explicitPairs)]) {
      const foldable =
        groupValues && findFoldablePairs(memberPairs, groupValues, length);
      if (foldable?.length > best.foldable.length) {
        best = { groupValues, foldable };
      }
    }

    skipped += explicitPairs.length - best.foldable.length;
    if (!best.foldable.length) {
      continue;
    }

    for (const { leftName, rightName } of best.foldable) {
      delete values[leftName][rightName];
      if (!Object.keys(values[leftName]).length) {
        delete values[leftName];
      }
    }

    if (!values[groupLeftName]) {
      values[groupLeftName] = {};
    }
    values[groupLeftName][groupRightName] = best.groupValues;
    compressed += best.foldable.length;
    groupPairs.push([groupLeftName, groupRightName]);
  }

  return { compressed, skipped, groupPairs };
}

function collectGroupMembers(mapping) {
  const members = new Map();
  for (const [glyphName, groupName] of Object.entries(mapping)) {
    if (!members.has(groupName)) {
      members.set(groupName, []);
    }
    members.get(groupName).push(glyphName);
  }
  return members;
}

// For each source, take the first value that is set, like the kerning lookup.
function resolveSourceValues(sourceValuesList, length) {
  return Array.from({ length }, (_, i) => {
    for (const sourceValues of sourceValuesList) {
      if (sourceValues?.[i] != null) {
        return sourceValues[i];
      }
    }
    return null;
  });
}

function mostCommonEffectiveValues(pairs) {
  const counts = new Map();
  let best;
  for (const { effective } of pairs) {
    const key = JSON.stringify(effective);
    const count = (counts.get(key)?.count || 0) + 1;
    counts.set(key, { count, effective });
    if (!best || count > best.count) {
      best = { count, effective };
    }
  }
  return best?.effective;
}

// Return the explicit glyph pairs that are redundant when the group pair has
// the given values, or null if these values would change any member pair.
function findFoldablePairs(memberPairs, groupValues, length) {
  const foldable = [];
  for (const pair of memberPairs) {
    const { explicit, fallbacks, effective } = pair;
    const keepsValue = (sourceValuesList) =>
      resolveSourceValues(sourceValuesList, length).every(
        (value, i) => value === effective[i]
      );
    if (explicit && keepsValue([...fallbacks, groupValues])) {
      foldable.push(pair);
    } else if (!keepsValue([explicit, ...fallbacks, groupValues])) {
      return null;
    }
  }
  return foldable;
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
