"""Open every exported file and compare it with the font it came from.

    venv/Scripts/python.exe compare-exports.py SOURCE.fontra EXPORTED_FOLDER

Prints OK, DIFFERENT, REFUSED or UNREADABLE per file and exits with 1 when something differs.
A difference is not always a fault: some formats have no place for some data.
"""

import asyncio
import json
import pathlib
import sys

from fontra.backends import getFileSystemBackend
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

BINARY = {".ttf", ".otf", ".woff2"}
SOURCES = {".fontra", ".designspace", ".ufo", ".rcjk"}


async def readFont(path):
    backend = getFileSystemBackend(pathlib.Path(path))
    glyphMap = await backend.getGlyphMap()
    glyphs = {}
    for name in glyphMap:
        glyph = await backend.getGlyph(name)
        default = glyph.layers[glyph.sources[0].layerName].glyph
        glyphs[name] = (
            round(default.xAdvance or 0),
            len(default.path.contourInfo or []),
            len(default.components),
            len(glyph.sources),
        )
    kerning = await backend.getKerning()
    pairs = sum(len(row) for table in kerning.values() for row in table.values.values())
    return {
        "glyph map": {name: sorted(codes) for name, codes in glyphMap.items()},
        "glyphs (advance, contours, components, sources)": glyphs,
        "axes": [axis.name for axis in (await backend.getAxes()).axes],
        "sources": len(await backend.getSources()),
        "kerning values": pairs,
        "has feature code": bool((await backend.getFeatures()).text.strip()),
    }


def short(value):
    text = str(value)
    return text if len(text) < 160 else text[:160] + "…"


def compareSource(path, source):
    exported = asyncio.run(readFont(path))
    problems = []
    for key, expected in source.items():
        found = exported[key]
        if found == expected:
            continue
        if isinstance(expected, dict):
            names = [n for n in expected if found.get(n) != expected[n]]
            extra = [n for n in found if n not in expected]
            example = [(n, expected[n], found.get(n)) for n in names[:3]]
            problems.append(f"{key}: {len(names)} differ {example}, extra {extra[:5]}")
        else:
            problems.append(f"{key}: {short(expected)} became {short(found)}")
    return "", problems


def compareBinary(path, source):
    font = TTFont(path, lazy=False)
    for tag in font.keys():
        if tag != "GlyphOrder":
            font[tag]  # raises if the table can't be read
    glyphs = source["glyphs (advance, contours, components, sources)"]
    order = font.getGlyphOrder()
    glyphSet = font.getGlyphSet()
    drawn = 0
    for name in order:
        pen = BoundsPen(glyphSet)
        glyphSet[name].draw(pen)
        drawn += pen.bounds is not None
    problems = []
    missing = [name for name in glyphs if name not in order]
    if missing:
        problems.append(f"{len(missing)} glyphs left out: {missing[:20]}")
    hmtx = font["hmtx"]
    widths = [n for n in order if n in glyphs and abs(hmtx[n][0] - glyphs[n][0]) > 1]
    if widths:
        problems.append(f"{len(widths)} widths differ: {widths[:5]}")
    cmap = font.getBestCmap()
    unmapped = [
        f"{name} U+{code:04X}"
        for name, codes in source["glyph map"].items()
        for code in codes
        if name in order and cmap.get(code) != name
    ]
    if unmapped:
        problems.append(f"{len(unmapped)} characters not mapped: {unmapped[:5]}")
    # The values in GPOS are not compared, only that kerning was not lost altogether
    if source["kerning values"] and "GPOS" not in font:
        problems.append("the kerning is gone")
    detail = f"{len(order)} glyphs, {drawn} with an outline"
    if "fvar" in font:
        axes = font["fvar"].axes
        detail += ", axes " + ", ".join(
            f"{a.axisTag} {a.minValue:g}..{a.maxValue:g}" for a in axes
        )
        instantiateVariableFont(TTFont(path), {a.axisTag: a.maxValue for a in axes})
        if len(axes) != len(source["axes"]):
            problems.append(f"axes: source has {source['axes']}")
    elif source["axes"]:
        problems.append("the font is not variable")
    return detail, problems


def main(sourcePath, folder):
    source = asyncio.run(readFont(sourcePath))
    for key, value in source.items():
        print(f"source {key}: {len(value) if isinstance(value, dict) else short(value)}")
    folder = pathlib.Path(folder)
    files = [p for p in sorted(folder.iterdir()) if p.suffix in BINARY | SOURCES]
    # A designspace has a UFO per source next to it. Those are read through it.
    # A variable font exported as UFO is a folder with both.
    files += sorted(folder.glob("* UFO/*.designspace"))
    parts = tuple(p.stem + "_" for p in files if p.suffix == ".designspace")
    files = [p for p in files if not (p.suffix == ".ufo" and p.name.startswith(parts))]
    if not files:
        sys.exit(f"nothing exported in {folder}")
    refusedPath = folder / "refused.json"
    refused = json.loads(refusedPath.read_text("utf-8")) if refusedPath.exists() else {}
    failed = False
    for path in files:
        if path.name in refused:
            print("REFUSED   ", path.name, " ".join(refused[path.name].split()))
            failed = True
            continue
        try:
            compare = compareBinary if path.suffix in BINARY else compareSource
            detail, problems = compare(path, source)
        except Exception as error:
            print(f"UNREADABLE {path.name}: {type(error).__name__}: {error}")
            failed = True
            continue
        print("DIFFERENT " if problems else "OK        ", path.relative_to(folder), detail)
        for problem in problems:
            print("            ", problem)
        failed = failed or bool(problems)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
