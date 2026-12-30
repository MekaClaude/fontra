// Interpolation compatibility checks and fixes for glyphs.
//
// Glyphs are compared across their active source layers. The comparison is
// about structure (contours, point order/types/start points, components and
// anchor names), not about the actual coordinates: masters are supposed to
// differ in coordinates.

import { VarPackedPath } from "./var-path.js";
import { translateText } from "./translate-text.js";

const TYPE_MASK = VarPackedPath.POINT_TYPE_MASK;

function getContourStartPoint(path, contourIndex) {
  if (contourIndex <= 0) {
    return 0;
  }
  return path.contourInfo[contourIndex - 1].endPoint + 1;
}

function getContourTypes(path, contourIndex) {
  const contour = path.contourInfo[contourIndex];
  const start = getContourStartPoint(path, contourIndex);
  const types = [];
  for (let i = start; i <= contour.endPoint; i++) {
    types.push(path.pointTypes[i] & TYPE_MASK);
  }
  return { types, isClosed: contour.isClosed };
}

function getContourCenter(path, contourIndex) {
  const contour = path.contourInfo[contourIndex];
  const start = getContourStartPoint(path, contourIndex);
  let x = 0;
  let y = 0;
  let count = 0;
  for (let i = start; i <= contour.endPoint; i++) {
    x += path.coordinates[i * 2];
    y += path.coordinates[i * 2 + 1];
    count++;
  }
  return count ? { x: x / count, y: y / count } : { x: 0, y: 0 };
}

function getContourPoints(path, contourIndex) {
  const contour = path.contourInfo[contourIndex];
  const start = getContourStartPoint(path, contourIndex);
  const points = [];
  for (let i = start; i <= contour.endPoint; i++) {
    points.push({
      x: path.coordinates[i * 2],
      y: path.coordinates[i * 2 + 1],
    });
  }
  return points;
}

function normalizePoints(points, center) {
  let sumSquares = 0;
  for (const point of points) {
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    sumSquares += dx * dx + dy * dy;
  }
  let scale = Math.sqrt(sumSquares / Math.max(points.length, 1));
  if (scale < 1e-9) {
    scale = 1;
  }
  return points.map((point) => ({
    x: (point.x - center.x) / scale,
    y: (point.y - center.y) / scale,
  }));
}

function getContourDescriptors(path) {
  const descriptors = [];
  for (let i = 0; i < path.numContours; i++) {
    const { types, isClosed } = getContourTypes(path, i);
    const center = getContourCenter(path, i);
    const points = getContourPoints(path, i);
    descriptors.push({
      contourIndex: i,
      types,
      isClosed,
      center,
      points,
      normalizedPoints: normalizePoints(points, center),
      signature: makeContourSignature(types, isClosed),
    });
  }
  return descriptors;
}

function makeContourSignature(types, isClosed) {
  if (!isClosed) {
    // Open contours cannot be rotated: their start point is meaningful.
    return "O:" + types.length + ":" + types.join(",");
  }
  // Minimal rotation of the cyclic point-type sequence, so closed contours
  // that only differ in their start point get the same signature.
  const n = types.length;
  let best = null;
  for (let k = 0; k < Math.max(n, 1); k++) {
    const rotated = [];
    for (let i = 0; i < n; i++) {
      rotated.push(types[(i + k) % n]);
    }
    const string = rotated.join(",");
    if (best === null || string < best) {
      best = string;
    }
  }
  return (isClosed ? "C:" : "O:") + n + ":" + (best ?? "");
}

function typesEqual(a, b) {
  return a.length === b.length && a.every((type, i) => type === b[i]);
}

function rotationCost(refPoints, targetPoints, offset) {
  const n = refPoints.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const refPoint = refPoints[i];
    const targetPoint = targetPoints[(i + offset) % n];
    const dx = refPoint.x - targetPoint.x;
    const dy = refPoint.y - targetPoint.y;
    sum += dx * dx + dy * dy;
  }
  return sum;
}

// Find the offset k for which rotating the target contour by k points aligns
// it with the reference contour. Point types must match under the rotation;
// among several type-compatible offsets (for example contours that only have
// on-curve points), the geometrically closest alignment wins. Offset 0 wins
// ties, so already-aligned contours are left alone. Returns -1 when no
// rotation makes the point types match.
function findBestRotationOffset(refDescriptor, targetDescriptor) {
  const n = refDescriptor.types.length;
  if (targetDescriptor.types.length !== n) {
    return -1;
  }
  if (!refDescriptor.isClosed) {
    return typesEqual(refDescriptor.types, targetDescriptor.types) ? 0 : -1;
  }
  let bestOffset = -1;
  let bestCost = Infinity;
  for (let k = 0; k < n; k++) {
    let typeMatch = true;
    for (let i = 0; i < n; i++) {
      if (targetDescriptor.types[(i + k) % n] !== refDescriptor.types[i]) {
        typeMatch = false;
        break;
      }
    }
    if (!typeMatch) {
      continue;
    }
    const cost = rotationCost(
      refDescriptor.normalizedPoints,
      targetDescriptor.normalizedPoints,
      k
    );
    if (cost < bestCost - 1e-9) {
      bestCost = cost;
      bestOffset = k;
    }
  }
  return bestOffset;
}

function contoursEqual(a, b, options = {}) {
  if (a.isClosed !== b.isClosed || !typesEqual(a.types, b.types)) {
    return false;
  }
  if (options.checkStartPoint) {
    return findBestRotationOffset(a, b) === 0;
  }
  return true;
}

function centerDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function matchContoursBySignature(refDescriptors, targetDescriptors) {
  // Find a bijection refIndex -> targetIndex for contours that have matching
  // structure. When several candidates match, prefer the closest center.
  const candidates = [];
  for (const ref of refDescriptors) {
    for (const target of targetDescriptors) {
      if (ref.signature !== target.signature) {
        continue;
      }
      candidates.push({
        refIndex: ref.contourIndex,
        targetIndex: target.contourIndex,
        distance: centerDistance(ref.center, target.center),
      });
    }
  }
  candidates.sort(
    (a, b) =>
      a.distance - b.distance ||
      a.refIndex - b.refIndex ||
      a.targetIndex - b.targetIndex
  );
  const mapping = new Array(refDescriptors.length).fill(undefined);
  const usedTargets = new Set();
  for (const candidate of candidates) {
    if (
      mapping[candidate.refIndex] !== undefined ||
      usedTargets.has(candidate.targetIndex)
    ) {
      continue;
    }
    mapping[candidate.refIndex] = candidate.targetIndex;
    usedTargets.add(candidate.targetIndex);
  }
  return mapping.every((value) => value !== undefined) ? mapping : null;
}

function compareContourPair(
  refDescriptor,
  targetDescriptor,
  layerName,
  referenceLayerName,
  issues
) {
  const refIndex = refDescriptor.contourIndex;
  const targetIndex = targetDescriptor.contourIndex;
  if (refDescriptor.isClosed !== targetDescriptor.isClosed) {
    issues.push({
      kind: "contour-closed",
      layerName,
      referenceLayerName,
      contourIndex: targetIndex,
      referenceContourIndex: refIndex,
      message: translateText(
        "contour %0 is %1 in the reference layer but %2 in this layer",
        refIndex,
        refDescriptor.isClosed ? translateText("closed") : translateText("open"),
        targetDescriptor.isClosed ? translateText("closed") : translateText("open")
      ),
    });
    return;
  }
  if (refDescriptor.types.length !== targetDescriptor.types.length) {
    issues.push({
      kind: "point-count",
      layerName,
      referenceLayerName,
      contourIndex: targetIndex,
      referenceContourIndex: refIndex,
      referencePointCount: refDescriptor.types.length,
      targetPointCount: targetDescriptor.types.length,
      message: translateText(
        "contour %0 has %1 points instead of %2",
        refIndex,
        targetDescriptor.types.length,
        refDescriptor.types.length
      ),
    });
    return;
  }
  const offset = findBestRotationOffset(refDescriptor, targetDescriptor);
  if (offset === 0) {
    return;
  }
  if (offset > 0) {
    issues.push({
      kind: "start-point",
      layerName,
      referenceLayerName,
      contourIndex: targetIndex,
      referenceContourIndex: refIndex,
      offset,
      message: translateText(
        "contour %0 has a different start point (rotation offset %1)",
        refIndex,
        offset
      ),
    });
  } else {
    issues.push({
      kind: "point-types",
      layerName,
      referenceLayerName,
      contourIndex: targetIndex,
      referenceContourIndex: refIndex,
      message: translateText("contour %0 has incompatible point types", refIndex),
    });
  }
}

function comparePaths(refPath, targetPath, layerName, referenceLayerName, issues) {
  const refContourCount = refPath?.numContours || 0;
  const targetContourCount = targetPath?.numContours || 0;
  if (refContourCount !== targetContourCount) {
    issues.push({
      kind: "contours",
      layerName,
      referenceLayerName,
      message: translateText(
        "contour count differs: %0 instead of %1",
        targetContourCount,
        refContourCount
      ),
    });
    return;
  }
  if (!refContourCount) {
    return;
  }

  const refDescriptors = getContourDescriptors(refPath);
  const targetDescriptors = getContourDescriptors(targetPath);

  const directCompatible = refDescriptors.every((ref, i) =>
    contoursEqual(ref, targetDescriptors[i], { checkStartPoint: true })
  );
  if (directCompatible) {
    return;
  }

  const mapping = matchContoursBySignature(refDescriptors, targetDescriptors);
  if (mapping) {
    if (mapping.some((targetIndex, refIndex) => targetIndex !== refIndex)) {
      issues.push({
        kind: "contour-order",
        layerName,
        referenceLayerName,
        message: translateText("contour order differs from the reference layer"),
      });
    }
    for (const refDescriptor of refDescriptors) {
      const targetDescriptor = targetDescriptors[mapping[refDescriptor.contourIndex]];
      compareContourPair(
        refDescriptor,
        targetDescriptor,
        layerName,
        referenceLayerName,
        issues
      );
    }
    return;
  }

  for (let i = 0; i < refContourCount; i++) {
    compareContourPair(
      refDescriptors[i],
      targetDescriptors[i],
      layerName,
      referenceLayerName,
      issues
    );
  }
}

function compareComponents(
  refGlyph,
  targetGlyph,
  layerName,
  referenceLayerName,
  issues
) {
  const refComponents = refGlyph?.components || [];
  const targetComponents = targetGlyph?.components || [];
  if (refComponents.length !== targetComponents.length) {
    issues.push({
      kind: "components",
      layerName,
      referenceLayerName,
      message: translateText(
        "component count differs: %0 instead of %1",
        targetComponents.length,
        refComponents.length
      ),
    });
    return;
  }
  for (let i = 0; i < refComponents.length; i++) {
    if (refComponents[i].name !== targetComponents[i].name) {
      issues.push({
        kind: "components",
        layerName,
        referenceLayerName,
        componentIndex: i,
        message: translateText(
          'component %0 is "%1" instead of "%2"',
          i,
          targetComponents[i].name,
          refComponents[i].name
        ),
      });
      return;
    }
  }
}

function sortedAnchorNames(glyph) {
  return (glyph?.anchors || [])
    .map((anchor) => anchor.name)
    .slice()
    .sort();
}

function compareAnchors(refGlyph, targetGlyph, layerName, referenceLayerName, issues) {
  const refNames = sortedAnchorNames(refGlyph);
  const targetNames = sortedAnchorNames(targetGlyph);
  if (
    refNames.length !== targetNames.length ||
    refNames.some((name, i) => name !== targetNames[i])
  ) {
    issues.push({
      kind: "anchors",
      layerName,
      referenceLayerName,
      message: translateText(
        "anchor names differ: [%0] instead of [%1]",
        targetNames.join(", "),
        refNames.join(", ")
      ),
    });
  }
}

function compareLayerGlyphs(referenceLayer, targetLayer, referenceLayerName) {
  const issues = [];
  const layerName = targetLayer.layerName;
  const refGlyph = referenceLayer.glyph;
  const targetGlyph = targetLayer.glyph;
  compareComponents(refGlyph, targetGlyph, layerName, referenceLayerName, issues);
  compareAnchors(refGlyph, targetGlyph, layerName, referenceLayerName, issues);
  comparePaths(
    refGlyph?.path,
    targetGlyph?.path,
    layerName,
    referenceLayerName,
    issues
  );
  return issues;
}

export function getActiveGlyphLayers(glyphLike) {
  const layers = [];
  const seen = new Set();
  for (const source of glyphLike?.sources || []) {
    if (source.inactive) {
      continue;
    }
    const layerName = source.layerName;
    if (!layerName || seen.has(layerName)) {
      continue;
    }
    const layer = glyphLike.layers?.[layerName];
    if (!layer?.glyph) {
      continue;
    }
    seen.add(layerName);
    layers.push({ layerName, glyph: layer.glyph });
  }
  return layers;
}

function scoreReferenceCandidate(layers, referenceLayer) {
  let incompatibleLayers = 0;
  let issueCount = 0;
  for (const layer of layers) {
    if (layer === referenceLayer) {
      continue;
    }
    const issues = compareLayerGlyphs(referenceLayer, layer, referenceLayer.layerName);
    if (issues.length) {
      incompatibleLayers++;
      issueCount += issues.length;
    }
  }
  return { incompatibleLayers, issueCount };
}

export function checkGlyphCompatibility(glyphLike, options = {}) {
  const activeLayers = getActiveGlyphLayers(glyphLike);
  const layerNames = activeLayers.map(({ layerName }) => layerName);
  if (activeLayers.length < 2) {
    return {
      compatible: true,
      referenceLayerName: layerNames[0],
      layerNames,
      issues: [],
      issueCounts: {},
      layers: activeLayers.map(({ layerName }) => ({
        layerName,
        compatible: true,
        issues: [],
      })),
    };
  }

  let referenceLayer = activeLayers.find(
    ({ layerName }) => layerName === options.referenceLayerName
  );
  if (!referenceLayer) {
    let bestScore = null;
    for (const candidate of activeLayers) {
      const score = scoreReferenceCandidate(activeLayers, candidate);
      if (
        bestScore === null ||
        score.incompatibleLayers < bestScore.incompatibleLayers ||
        (score.incompatibleLayers === bestScore.incompatibleLayers &&
          score.issueCount < bestScore.issueCount)
      ) {
        bestScore = score;
        referenceLayer = candidate;
      }
    }
  }
  const referenceLayerName = referenceLayer.layerName;

  const allIssues = [];
  const layers = activeLayers.map((layer) => {
    if (layer === referenceLayer) {
      return { layerName: layer.layerName, compatible: true, issues: [] };
    }
    const issues = compareLayerGlyphs(referenceLayer, layer, referenceLayerName);
    allIssues.push(...issues);
    return {
      layerName: layer.layerName,
      compatible: issues.length === 0,
      issues,
    };
  });

  const issueCounts = {};
  for (const issue of allIssues) {
    issueCounts[issue.kind] = (issueCounts[issue.kind] || 0) + 1;
  }

  return {
    compatible: allIssues.length === 0,
    referenceLayerName,
    layerNames,
    issues: allIssues,
    issueCounts,
    layers,
  };
}

function selectReferenceLayer(glyphLike, options = {}) {
  const activeLayers = getActiveGlyphLayers(glyphLike);
  if (!activeLayers.length) {
    return null;
  }
  if (options.referenceLayerName) {
    const found = activeLayers.find(
      ({ layerName }) => layerName === options.referenceLayerName
    );
    if (found) {
      return found;
    }
  }
  const report = checkGlyphCompatibility(glyphLike);
  return (
    activeLayers.find(({ layerName }) => layerName === report.referenceLayerName) ||
    activeLayers[0]
  );
}

// Rotate contours in non-reference layers so their start points match the
// reference layer. Only contours whose point-type sequence matches under a
// cyclic rotation are changed. Returns { changedLayers, changedContours }.
export function matchStartPoints(glyphLike, options = {}) {
  const referenceLayer = selectReferenceLayer(glyphLike, options);
  const result = { changedLayers: [], changedContours: 0 };
  if (!referenceLayer) {
    return result;
  }
  const refPath = referenceLayer.glyph?.path;
  if (!refPath) {
    return result;
  }

  for (const layer of getActiveGlyphLayers(glyphLike)) {
    if (layer.layerName === referenceLayer.layerName) {
      continue;
    }
    const targetPath = layer.glyph?.path;
    if (!targetPath || targetPath.numContours !== refPath.numContours) {
      continue;
    }
    let layerChanged = false;
    const refDescriptors = getContourDescriptors(refPath);
    const targetDescriptors = getContourDescriptors(targetPath);
    for (let contourIndex = 0; contourIndex < refPath.numContours; contourIndex++) {
      const refDescriptor = refDescriptors[contourIndex];
      const targetDescriptor = targetDescriptors[contourIndex];
      if (
        refDescriptor.isClosed !== targetDescriptor.isClosed ||
        refDescriptor.types.length !== targetDescriptor.types.length
      ) {
        continue;
      }
      const offset = findBestRotationOffset(refDescriptor, targetDescriptor);
      if (offset <= 0) {
        continue;
      }
      const unpacked = targetPath.getUnpackedContour(contourIndex);
      const points = [
        ...unpacked.points.slice(offset),
        ...unpacked.points.slice(0, offset),
      ];
      targetPath.setUnpackedContour(contourIndex, { ...unpacked, points });
      result.changedContours++;
      layerChanged = true;
    }
    if (layerChanged) {
      result.changedLayers.push(layer.layerName);
    }
  }
  return result;
}

// Reorder contours in non-reference layers so their order matches the
// reference layer. Contours are matched by structure, then by center
// proximity. Returns { changedLayers, changedPaths }.
export function matchContourOrder(glyphLike, options = {}) {
  const referenceLayer = selectReferenceLayer(glyphLike, options);
  const result = { changedLayers: [] };
  if (!referenceLayer) {
    return result;
  }
  const refPath = referenceLayer.glyph?.path;
  if (!refPath) {
    return result;
  }
  const refDescriptors = getContourDescriptors(refPath);

  for (const layer of getActiveGlyphLayers(glyphLike)) {
    if (layer.layerName === referenceLayer.layerName) {
      continue;
    }
    const targetPath = layer.glyph?.path;
    if (!targetPath || targetPath.numContours !== refPath.numContours) {
      continue;
    }
    if (!refDescriptors.length) {
      continue;
    }
    const targetDescriptors = getContourDescriptors(targetPath);
    const mapping = matchContoursBySignature(refDescriptors, targetDescriptors);
    if (
      !mapping ||
      mapping.every((targetIndex, refIndex) => targetIndex === refIndex)
    ) {
      continue;
    }
    const unpackedContours = mapping.map((targetIndex) =>
      targetPath.getUnpackedContour(targetIndex)
    );
    layer.glyph.path = VarPackedPath.fromUnpackedContours(unpackedContours);
    result.changedLayers.push(layer.layerName);
  }
  return result;
}

export function formatCompatibilityIssueKinds(report) {
  return Object.entries(report.issueCounts || {}).map(([kind, count]) => ({
    kind,
    count,
  }));
}
