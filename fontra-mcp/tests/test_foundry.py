"""Tests for the pure Part Foundry helpers."""

import pytest

from fontra.core.path import PackedPath

from fontra_mcp.foundry import (
    componentDepths,
    componentDiff,
    contoursBounds,
    isNonExporting,
    isPartGlyph,
    makePartName,
    matchPartToken,
    partKind,
    partLabel,
    requiredBaseAnchors,
    snapTranslate,
    subsetContours,
    suggestedTransform,
    withoutContours,
)


def _makePath(numContours=3, pointsPerContour=2):
    """A simple two-point-per-contour packed path for testing."""
    contours = []
    for c in range(numContours):
        contours.append(
            {
                "isClosed": True,
                "points": [
                    {"x": c * 100 + p, "y": p, "type": "line"}
                    for p in range(pointsPerContour)
                ],
            }
        )
    return PackedPath.fromUnpackedContours(contours)


def test_part_naming_convention():
    assert partKind("_part.shoulder") == "part"
    assert partKind("_corner.leftSerif") == "corner"
    assert partKind("_smart.bowl") == "smart"
    assert partKind("n") is None
    assert partKind("_tail.Q") is None
    assert isPartGlyph("_part.x") is True
    assert isPartGlyph("A") is False
    assert isNonExporting("_part.x") is True
    assert isNonExporting("A") is False


def test_make_part_name_is_always_non_exporting():
    assert makePartName("part", "A") == "_part.A"
    assert makePartName("corner", "left serif") == "_corner.left.serif"
    assert makePartName("smart", ".bowl") == "_smart.bowl"


def test_subset_and_without_contours_partition_the_path():
    path = _makePath(3)
    first = subsetContours(path, [0])
    rest = withoutContours(path, [0])
    assert len(first.contourInfo) == 1
    assert len(rest.contourInfo) == 2
    # Coordinates preserved: first contour started at (0,0),(1,1)
    assert first.coordinates[:4] == [0, 0, 1, 1]
    # The rest start with the original second contour at x=100
    assert rest.coordinates[:2] == [100, 0]


def test_subset_out_of_range_indices_ignored():
    path = _makePath(2)
    subset = subsetContours(path, [99])
    assert subset.isEmpty()
    assert contoursBounds(subset, [0]) is None


def test_required_base_anchors():
    assert requiredBaseAnchors({"_connect", "top", "_top", "origin"}) == {
        "connect",
        "top",
    }
    assert requiredBaseAnchors({"connect"}) == set()
    assert requiredBaseAnchors(set()) == set()


def test_component_depths_chain():
    depths, cycles = componentDepths({"a": {"b"}, "b": {"c"}})
    assert cycles == []
    assert depths == {"a": 2, "b": 1, "c": 0}


def test_component_depths_plain_composite_is_depth_one():
    """A composite of simple glyphs is depth 1, not 'deep nesting'."""
    depths, cycles = componentDepths({"Aacute": {"A", "acute"}})
    assert cycles == []
    assert depths["Aacute"] == 1


def test_component_depths_cycle_is_reported_not_counted():
    depths, cycles = componentDepths({"a": {"b"}, "b": {"a"}})
    assert len(cycles) == 1
    assert set(cycles[0]) == {"a", "b"}
    # Cycle members are reported as cycles, never as nesting depths.
    assert depths == {}


def test_component_depths_missing_component_is_a_leaf():
    depths, cycles = componentDepths({"a": {"ghost"}})
    assert cycles == []
    assert depths["a"] == 1
    assert depths["ghost"] == 0


def test_part_label():
    assert partLabel("_part.shoulder") == "shoulder"
    assert partLabel("_corner.leftSerif") == "leftSerif"
    assert partLabel("A") == ""


def test_match_part_token_prefers_exact_then_containment():
    parts = ["_part.arch", "_part.archRight", "_part.stem"]
    assert matchPartToken("arch", parts) == "_part.arch"
    assert matchPartToken("right_stem", parts) == "_part.stem"
    assert matchPartToken("bowl", parts) is None
    assert matchPartToken("", parts) is None


def test_suggested_transform_snaps_part_onto_base():
    assert suggestedTransform((10, 5), (100, 50)) == {
        "translateX": 90,
        "translateY": 45,
    }


def test_snap_translate_identity():
    from fontTools.misc.transform import DecomposedTransform

    delta = snapTranslate(DecomposedTransform(), (10, 5), (100, 50))
    assert delta == {"translateX": 90, "translateY": 45}


def test_snap_translate_preserves_rotation_and_scale():
    from dataclasses import replace

    from fontTools.misc.transform import DecomposedTransform

    transform = DecomposedTransform(
        translateX=10, translateY=20, rotation=0.5, scaleX=2.0, scaleY=1.5
    )
    part, base = (5, 7), (100, 50)
    delta = snapTranslate(transform, part, base)
    snapped = replace(
        transform,
        translateX=transform.translateX + delta["translateX"],
        translateY=transform.translateY + delta["translateY"],
    )
    point = snapped.toTransform().transformPoint(part)
    assert point == pytest.approx(base)
    # The linear part is untouched.
    assert (snapped.rotation, snapped.scaleX, snapped.scaleY) == (0.5, 2.0, 1.5)


def test_component_diff():
    diff = componentDiff({"_part.a", "_part.old"}, ["_part.a", "_part.new"])
    assert diff == {
        "alreadyPresent": ["_part.a"],
        "missing": ["_part.new"],
        "extra": ["_part.old"],
    }
