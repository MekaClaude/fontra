import pytest

from fontra.core import shapebuilder
from fontra.core.path import PackedPath
from fontra.core.serverutils import apiFunctions
from fontra.core.shapebuilder import ShapeBuilderError, applyShapeBuilder, getRegions


def rect(x, y, w, h, reverse=False):
    points = [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]
    if reverse:
        points = points[:1] + points[:0:-1]
    return {"points": [{"x": x, "y": y} for x, y in points], "isClosed": True}


def makePath(*contours):
    return PackedPath.fromUnpackedContours(list(contours))


def bounds(path):
    xs, ys = path.coordinates[0::2], path.coordinates[1::2]
    return min(xs), min(ys), max(xs), max(ys)


def find(path, x, y):
    """Return the index of the region at the point"""
    [index] = [
        i
        for i, region in enumerate(getRegions(path))
        if shapebuilder.fontraPathToSkiaPath(region["path"]).contains((x, y))
    ]
    return index


def apply(path, points, operation):
    indices = [find(path, x, y) for x, y in points]
    return applyShapeBuilder({"a": path}, "a", indices, operation)["a"]


def pointSets(path):
    return sorted(
        sorted((p["x"], p["y"]) for p in c["points"]) for c in path.unpackedContours()
    )


bar = rect(0, 40, 200, 20)
stem = rect(90, 0, 20, 100)
cross = makePath(bar, stem)
donut = makePath(rect(0, 0, 100, 100), rect(25, 25, 50, 50, reverse=True))


def test_regions_cross():
    regions = getRegions(cross)
    assert len(regions) == 5
    assert all(region["filled"] for region in regions)


def test_regions_hole():
    assert sorted(region["filled"] for region in getRegions(donut)) == [False, True]


def test_regions_empty_and_open():
    openContour = rect(0, 0, 10, 10) | {"isClosed": False}
    assert getRegions(PackedPath()) == []
    assert getRegions(makePath(openContour)) == []


def test_merge_all():
    result = apply(cross, [(10, 50), (100, 50), (190, 50), (100, 10), (100, 90)], "merge")
    assert len(result.contourInfo) == 1
    assert len(result.pointTypes) == 12


def test_merge_complete_shape_has_no_extra_points():
    # The bar is merged as a whole, so the stem must not leave points on it
    result = apply(cross, [(10, 50), (100, 50), (190, 50)], "merge")
    assert pointSets(result) == sorted(
        [
            pointSets(makePath(bar))[0],
            [(90, 0), (90, 40), (110, 0), (110, 40)],
            [(90, 60), (90, 100), (110, 60), (110, 100)],
        ]
    )


def test_erase():
    result = apply(cross, [(100, 10)], "erase")
    assert bounds(result) == (0, 40, 200, 100)


def test_erase_everything():
    assert apply(donut, [(5, 5)], "erase") == PackedPath()


def test_merge_fills_hole():
    result = apply(donut, [(5, 5), (50, 50)], "merge")
    assert pointSets(result) == [[(0, 0), (0, 100), (100, 0), (100, 100)]]


def test_no_duplicate_leftovers():
    # Select all but the middle, which is part of both shapes. It must stay only once:
    # expect that piece, plus the counter it sits in.
    result = apply(cross, [(10, 50), (190, 50), (100, 10), (100, 90)], "merge")
    square = [(90, 40), (90, 60), (110, 40), (110, 60)]
    assert pointSets(result).count(square) == 2


def test_noops_return_path_unchanged():
    assert apply(donut, [(5, 5)], "merge") == donut
    assert apply(donut, [(50, 50)], "erase") == donut


@pytest.mark.parametrize("operation", ["merge", "erase"])
def test_untouched_contours_are_kept(operation):
    openContour = rect(500, 0, 10, 10) | {"isClosed": False}
    other = rect(300, 0, 50, 50)
    other["points"][0]["attrs"] = {"name": "keep me"}
    path = makePath(openContour, bar, stem, other)
    result = apply(path, [(100, 50), (100, 10)], operation).unpackedContours()
    originals = path.unpackedContours()
    assert result[0] == originals[0]
    assert result[-1] == originals[-1]


@pytest.mark.parametrize("reverse", [False, True])
def test_direction_is_kept(reverse):
    path = makePath(rect(0, 0, 100, 100, reverse), rect(50, 50, 100, 100, reverse))
    result = apply(path, [(10, 10), (75, 75)], "merge")
    toSkia = shapebuilder.fontraPathToSkiaPath
    assert {c.clockwise for c in toSkia(result).contours} == {reverse}


def test_opposite_directions_keep_white():
    # The overlap is white. Erasing elsewhere must not turn it into ink.
    path = makePath(rect(0, 0, 100, 100), rect(50, 50, 100, 100, reverse=True))
    result = apply(path, [(10, 10)], "erase")
    toSkia = shapebuilder.fontraPathToSkiaPath
    assert not any(
        toSkia(region["path"]).contains((75, 75))
        for region in getRegions(result)
        if region["filled"]
    )


def test_multiple_layers():
    bold = makePath(rect(0, 30, 400, 40), rect(150, 0, 100, 100))
    paths = {"light": cross, "bold": bold}
    result = applyShapeBuilder(paths, "light", [find(cross, 100, 10)], "erase")
    assert bounds(result["light"]) == (0, 40, 200, 100)
    assert bounds(result["bold"]) == (0, 30, 400, 100)
    assert [len(c["points"]) for c in result["light"].unpackedContours()] == [
        len(c["points"]) for c in result["bold"].unpackedContours()
    ]


def test_incompatible_layers():
    apart = makePath(bar, rect(300, 0, 20, 100))
    with pytest.raises(ShapeBuilderError, match="differently in layer 'b'"):
        applyShapeBuilder({"a": cross, "b": apart}, "a", [0], "erase")


def test_damaged_result_is_refused(monkeypatch):
    monkeypatch.setattr(shapebuilder, "_cleanContours", lambda path: [])
    with pytest.raises(ShapeBuilderError, match="accurately"):
        apply(cross, [(100, 50), (100, 10)], "merge")


def test_api():
    from fontra.core.classes import unstructure

    path = unstructure(cross)
    regions = apiFunctions["getShapeBuilderRegions"](path)
    assert len(regions) == 5
    result = apiFunctions["applyShapeBuilder"]({"a": path}, "a", [0], "erase")
    assert result["a"] != path
