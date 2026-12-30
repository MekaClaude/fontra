"""The calls an agent designs with: look, space, build, check, and go back.

They work on all masters at once, in the units a type designer thinks in, so
an agent does not have to send whole outlines back and forth.
"""

from __future__ import annotations

import copy
import itertools
from dataclasses import replace
from types import SimpleNamespace
from typing import Any

from fontra.core.classes import (
    Component,
    DiscreteFontAxis,
    FontSource,
    GlyphSource,
    Kerning,
    Layer,
    StaticGlyph,
    VariableGlyph,
    structure,
    unstructure,
)
from fontra.core.instancer import FontInstancer, GlyphInstance
from fontra.core.path import PackedPath
from fontra.core.varutils import mapAxesFromUserSpaceToSourceSpace
from fontTools.misc.transform import DecomposedTransform, Transform

from . import checks, picture
from .base import (
    FontServiceError,
    _currentChange,
    _hashGlyph,
    fontCall,
)

DEFAULT_KERN_TABLE = "kern"
SPACING_KEYS = {"left", "right", "advance"}


class DesignMixin:
    """Part of FontService."""

    # ------------------------------------------------------------------
    # Masters, and what is drawn in them
    # ------------------------------------------------------------------

    async def _instancer(self, handler) -> FontInstancer:
        # Reads through the handler, so it sees what the agent sees
        instancer = FontInstancer(
            SimpleNamespace(
                getAxes=handler.getAxes,
                getSources=handler.getSources,
                getGlyph=handler.getGlyph,
            )
        )
        await instancer._ensureSetup()
        return instancer

    async def _drawnLayers(
        self, handler, glyph: VariableGlyph
    ) -> dict[str, PackedPath]:
        """{layer name: path} with the components, each from the same master"""
        return {
            name: drawn.path
            for name, drawn in (await self._decomposedLayers(handler, glyph)).items()
        }

    async def _decomposedLayers(
        self, handler, glyph: VariableGlyph
    ) -> dict[str, StaticGlyph]:
        instancer = await self._instancer(handler)
        axisNames = instancer.fontAxisNames
        locations = {
            source.layerName: instancer.getGlyphSourceLocation(source)
            for source in reversed(glyph.sources or [])
        }
        result = {}
        for name, layer in glyph.layers.items():
            staticGlyph = replace(layer.glyph, path=layer.glyph.path.asPackedPath())
            if not staticGlyph.components:
                result[name] = staticGlyph
                continue
            location = _defaultLocation(instancer) | locations.get(name, {})
            instance = GlyphInstance(
                glyph.name,
                staticGlyph,
                [bool(c.location) for c in staticGlyph.components],
                {k: v for k, v in location.items() if k in axisNames},
                instancer,
            )
            result[name] = await instance.decomposed()
        return result

    def _resolveMaster(self, handler, glyph, master: str, fontSources) -> str:
        """The layer of `glyph` for a master, given by layer, id or name"""
        if master in glyph.layers:
            return master
        for source in glyph.sources or []:
            fontSource = (fontSources or {}).get(source.locationBase)
            names = {
                source.name,
                source.locationBase,
                getattr(fontSource, "name", None),
            }
            if master in names:
                return source.layerName
        raise FontServiceError(
            f"Glyph {glyph.name!r} has no master {master!r} "
            f"(masters: {checks.activeLayers(glyph)})"
        )

    async def _interpolating(self, handler, glyph) -> list[list[str]]:
        """The masters, grouped by their place on the on/off axes such as italic"""
        axes = (await handler.getAxes()).axes
        discrete = [a for a in axes if isinstance(a, DiscreteFontAxis)]
        fontSources = await handler.getSources() or {}
        groups: dict[tuple, list[str]] = {}
        for source in glyph.sources or []:
            if source.inactive or source.layerName not in glyph.layers:
                continue
            base = fontSources.get(source.locationBase)
            location = (base.location if base is not None else {}) | source.location
            key = tuple(location.get(a.name, a.defaultValue) for a in discrete)
            group = groups.setdefault(key, [])
            if source.layerName not in group:
                group.append(source.layerName)
        return list(groups.values())

    async def _matchingLayerName(self, handler, glyph, layerName: str, other) -> str:
        """The layer of glyph `other` at the same location as a layer of `glyph`"""
        instancer = await self._instancer(handler)
        default = _defaultLocation(instancer)

        def locationOf(source: GlyphSource) -> dict:
            return default | instancer.getGlyphSourceLocation(source)

        location = next(
            (locationOf(s) for s in glyph.sources or [] if s.layerName == layerName),
            default,
        )
        for source in other.sources or []:
            if not source.inactive and locationOf(source) == location:
                return source.layerName
        return self._defaultLayerName(other)

    # ------------------------------------------------------------------
    # Look
    # ------------------------------------------------------------------

    @fontCall
    async def drawGlyphs(
        self,
        font: str,
        text: str | None = None,
        glyphs: list[str] | None = None,
        masters: list[str] | None = None,
        location: dict | None = None,
        points: bool = False,
        kerning: bool = True,
        size: float | None = None,
    ) -> tuple[bytes, dict]:
        """Draw glyphs as they would be typeset. Return the PNG and a description."""
        if bool(text) == bool(glyphs):
            raise FontServiceError("Pass either text or glyphs.")
        if size is not None and not 20 <= size <= 1500:
            raise FontServiceError("size must be between 20 and 1500 pixels per em.")
        handler = self._getHandler(font)
        glyphMap = await handler.getGlyphMap()
        unmapped = []
        if text:
            byCodepoint: dict[int, str] = {}
            for name, codepoints in sorted(glyphMap.items()):
                for codepoint in codepoints:
                    byCodepoint.setdefault(codepoint, name)
            glyphs = []
            for char in text:
                name = byCodepoint.get(ord(char))
                if name is None and char == " ":
                    name = " "
                if name is None:
                    unmapped.append(char)
                    name = f"U+{ord(char):04X}"
                glyphs.append(name)
        assert glyphs is not None
        if len(glyphs) > 400:
            raise FontServiceError("Too many glyphs for one picture (at most 400).")
        missing = sorted({n for n in glyphs if n not in glyphMap and n != " "})

        instancer = await self._instancer(handler)
        fontSources = await handler.getSources() or {}
        rows: list[dict] = []
        shown = []
        unitsPerEm = await handler.getUnitsPerEm()
        for (
            label,
            sourceLocation,
            identifier,
            lineMetrics,
        ) in await self._picturedMasters(
            instancer,
            handler,
            set(glyphs) - set(missing),
            fontSources,
            masters,
            location,
        ):
            kern = await self._kernLookup(handler, identifier) if kerning else None
            unit = 1000 / unitsPerEm
            x = 0.0
            previous = None
            items: list[dict] = []
            for name in glyphs:
                if name not in glyphMap:
                    advance = 0.25 * unitsPerEm if name == " " else 0.5 * unitsPerEm
                    path = PackedPath() if name == " " else None
                else:
                    glyphInstancer = await instancer.getGlyphInstancer(name, True)
                    instance = glyphInstancer.instantiate(sourceLocation)
                    path = (await instance.decomposed()).path
                    advance = instance.glyph.xAdvance or 0
                if kern is not None and previous is not None:
                    x += kern(previous, name)
                items.append(
                    {
                        "name": name,
                        "path": (
                            path.transformed(Transform().scale(unit))
                            if path is not None and unit != 1 and not points
                            else path
                        ),
                        "x": x * unit,
                        "advance": advance * unit,
                    }
                )
                x += advance
                previous = name
            lines = {k: v * unit for k, v in lineMetrics.items()}
            tops = [800, *lines.values()]
            bottoms = [-200, *lines.values()]
            for item in items:
                if item["path"] is not None and not item["path"].isEmpty():
                    bounds = item["path"].getControlBounds()
                    bottoms.append(bounds[1])
                    tops.append(bounds[3])
            rows.append(
                {
                    "label": label,
                    "lines": lines,
                    "ascender": min(max(tops), 3000) + 20,
                    "descender": max(min(bottoms), -2000) - 20,
                    "glyphs": items,
                }
            )
            shown.append(label)
        png = picture.drawRows(rows, size=size, points=points)
        info: dict[str, Any] = {"font": font, "rows": shown, "glyphs": len(glyphs)}
        if missing:
            info["missingGlyphs"] = missing
        if unmapped:
            info["charactersWithoutGlyph"] = sorted(set(unmapped))
        if instancer._glyphErrors:
            info["errors"] = sorted(instancer._glyphErrors)
        if kerning and location is not None:
            info["note"] = "Kerning is only shown at a master, not in between."
        return png, info

    async def _picturedMasters(
        self, instancer, handler, names, fontSources, masters, location
    ):
        """[(label, location, source identifier or None, line metrics)]"""
        default = _defaultLocation(instancer)
        if location is not None:
            unknown = set(location) - set(default)
            if unknown:
                raise FontServiceError(
                    f"Unknown axis {sorted(unknown)} (font axes: {sorted(default)})"
                )
            label = ", ".join(f"{k} {v:g}" for k, v in location.items()) or "default"
            return [(label, default | location, None, {})]

        def describe(identifier: str, source: FontSource):
            metrics = {
                name: metric.value
                for name, metric in source.lineMetricsHorizontalLayout.items()
            }
            return (source.name, default | source.location, identifier, metrics)

        if masters:
            result = []
            for master in masters:
                found = [
                    (identifier, source)
                    for identifier, source in fontSources.items()
                    if master in (identifier, source.name)
                ]
                if not found:
                    raise FontServiceError(
                        f"Unknown master {master!r} (masters: {sorted(fontSources)})"
                    )
                result.append(describe(*found[0]))
            return result

        # The masters that these glyphs have
        locations = []
        for name in names:
            glyph = await handler.getGlyph(name)
            for source in (glyph.sources if glyph is not None else None) or []:
                if not source.inactive:
                    locations.append(default | instancer.getGlyphSourceLocation(source))
        result = [
            describe(identifier, source)
            for identifier, source in fontSources.items()
            if not source.isSparse and default | source.location in locations
        ]
        # The default master first
        result.sort(key=lambda item: item[1] != default)
        return result or [("default", default, None, {})]

    async def _kernLookup(self, handler, identifier: str | None):
        """Return a function (left, right) -> value at a master, as the app does it"""
        tables = await handler.getKerning() or {}
        table = tables.get(DEFAULT_KERN_TABLE)
        if table is None or identifier not in table.sourceIdentifiers:
            return lambda left, right: 0
        index = table.sourceIdentifiers.index(identifier)
        side1 = {n: "@" + g for g, names in table.groupsSide1.items() for n in names}
        side2 = {n: "@" + g for g, names in table.groupsSide2.items() for n in names}

        def lookup(left: str, right: str) -> float:
            for a, b in itertools.product(
                (left, side1.get(left)), (right, side2.get(right))
            ):
                values = table.values.get(a, {}).get(b, [])
                if index < len(values) and values[index] is not None:
                    return values[index]
            return 0

        return lookup

    # ------------------------------------------------------------------
    # Spacing
    # ------------------------------------------------------------------

    @fontCall
    async def getSpacing(
        self, font: str, glyphs: list[str], masters: list[str] | None = None
    ) -> dict:
        """{glyph: {master: [left side, right side, advance]}}, with components"""
        handler = self._getHandler(font)
        fontSources = await handler.getSources()
        table: dict[str, dict] = {}
        missing = []
        for name in glyphs:
            glyph = await handler.getGlyph(name)
            if glyph is None:
                missing.append(name)
                continue
            drawn = await self._drawnLayers(handler, glyph)
            layerNames = checks.activeLayers(glyph)
            if masters:
                layerNames = [
                    self._resolveMaster(handler, glyph, m, fontSources) for m in masters
                ]
            table[name] = {
                layerName: _spacing(drawn[layerName], glyph.layers[layerName].glyph)
                for layerName in layerNames
            }
        result = {
            "font": font,
            "spacing": table,
            "note": "[left side, right side, advance width] per master. The sides are "
            "null if nothing is drawn.",
        }
        if missing:
            result["missingGlyphs"] = missing
        return result

    @fontCall
    async def setSpacing(
        self,
        font: str,
        spacing: dict[str, dict],
        updateComposites: bool = True,
        dryRun: bool = True,
    ) -> dict:
        """Set the sides of glyphs, by moving what is in them, in one change.

        `spacing` is `{glyph: {master: {"left": 60, "right": 50}}}`, or
        `{glyph: {"left": 60}}` for the same value in all masters. A side that is
        not given stays as it is. For a glyph without a drawing, such as the
        space, pass `{"advance": 250}`.
        """
        self._requireWrites()
        handler = self._getHandler(font)
        fontSources = await handler.getSources()
        cache: dict[str, VariableGlyph] = {}
        before: dict[str, dict] = {}
        moved: list[tuple[str, str, float, float, float]] = []

        for name, perMaster in spacing.items():
            glyph = await handler.getGlyph(name)
            if glyph is None:
                raise FontServiceError(f"Glyph not found: {name!r}")
            if not isinstance(perMaster, dict) or not perMaster:
                raise FontServiceError(f"No spacing given for {name!r}.")
            if set(perMaster) <= SPACING_KEYS:
                perMaster = {m: perMaster for m in checks.activeLayers(glyph)}
            drawn = await self._drawnLayers(handler, glyph)
            layers = dict(glyph.layers)
            before[name] = {}
            for master, values in perMaster.items():
                if not isinstance(values, dict) or not set(values) <= SPACING_KEYS:
                    raise FontServiceError(
                        f"Spacing of {name!r} in {master!r} must have 'left' and/or "
                        "'right', or 'advance'."
                    )
                if checks.findBadNumber(values) or not all(
                    isinstance(v, (int, float)) for v in values.values()
                ):
                    raise FontServiceError(f"Spacing of {name!r} must be numbers.")
                layerName = self._resolveMaster(handler, glyph, master, fontSources)
                staticGlyph = layers[layerName].glyph
                old = _spacing(drawn[layerName], staticGlyph)
                before[name][layerName] = old
                left, right, advance = old
                oldAdvance = advance or 0
                if "advance" in values:
                    if len(values) > 1:
                        raise FontServiceError(
                            "Pass either 'advance' or the sides, not both."
                        )
                    dx, newAdvance = 0, values["advance"]
                elif left is None:
                    raise FontServiceError(
                        f"Nothing is drawn in {name!r}, so it has no sides. "
                        "Pass 'advance'."
                    )
                else:
                    # Work with the difference, so what stays is not rounded
                    dx = values.get("left", left) - left
                    newAdvance = oldAdvance + dx + values.get("right", right) - right
                if newAdvance < 0:
                    raise FontServiceError(
                        f"{name!r} would get a negative advance width in {layerName!r}."
                    )
                newAdvance = _tidy(newAdvance)
                layers[layerName] = replace(
                    layers[layerName],
                    glyph=replace(_moveGlyph(staticGlyph, dx), xAdvance=newAdvance),
                )
                moved.append((name, layerName, dx, oldAdvance, newAdvance))
            cache[name] = replace(glyph, layers=layers)

        composites, untouched = {}, []
        if updateComposites:
            composites, untouched = await self._respaceComposites(
                handler, font, moved, cache
            )
        cache.update(composites)

        after = {}
        for name in spacing:
            drawn = await self._drawnLayers(handler, cache[name])
            after[name] = {
                layerName: _spacing(
                    drawn[layerName], cache[name].layers[layerName].glyph
                )
                for layerName in before[name]
            }
        result: dict[str, Any] = {
            "font": font,
            "before": before,
            "after": after,
            "updatedComposites": sorted(composites),
        }
        if untouched:
            result["checkThese"] = untouched
            result["note"] = (
                "The glyphs in 'checkThese' use a glyph that moved, but are not simply "
                "spaced like it. Look at them."
            )
        if dryRun:
            result["dryRun"] = True
            return result
        for name, glyph in cache.items():
            await self._writeGlyph(
                handler, name, glyph, await self._codepointsFor(handler, name, None)
            )
        result["written"] = True
        return result

    async def _respaceComposites(self, handler, font, moved, cache):
        """Accented letters keep the width of their base, and their accent its place"""
        composites: dict[str, VariableGlyph] = {}
        untouched = set()
        for name, layerName, dx, oldAdvance, newAdvance in moved:
            for user in (await self.findGlyphsUsing(font, name))["glyphs"]:
                if user in cache:
                    continue
                glyph = composites.get(user) or await handler.getGlyph(user)
                userLayerName = await self._matchingLayerName(
                    handler, cache[name], layerName, glyph
                )
                layer = glyph.layers[userLayerName]
                components = layer.glyph.components or []
                base = components[0] if components else None
                if (
                    base is None
                    or base.name != name
                    or base.location
                    or base.transformation != DecomposedTransform()
                    or layer.glyph.xAdvance != oldAdvance
                    or any(c.name == name for c in components[1:])
                ):
                    untouched.add(user)
                    continue
                newGlyph = replace(_moveGlyph(layer.glyph, dx), xAdvance=newAdvance)
                # The base has moved by itself
                newGlyph = replace(
                    newGlyph, components=[base, *(newGlyph.components[1:])]
                )
                composites[user] = replace(
                    glyph,
                    layers=glyph.layers
                    | {userLayerName: replace(layer, glyph=newGlyph)},
                )
        return composites, sorted(untouched)

    # ------------------------------------------------------------------
    # Build
    # ------------------------------------------------------------------

    @fontCall
    async def buildGlyph(
        self,
        font: str,
        glyphName: str,
        base: str,
        marks: list[str | dict],
        codepoints: list[int] | None = None,
        overwrite: bool = False,
        dryRun: bool = True,
    ) -> dict:
        """Build a glyph such as Eacute from a base and marks, in all masters."""
        self._requireWrites()
        handler = self._getHandler(font)
        glyphMap = await handler.getGlyphMap()
        if glyphName in glyphMap and not overwrite:
            raise FontServiceError(
                f"{glyphName!r} exists already. Pass overwrite=True to replace it."
            )
        baseGlyph = await handler.getGlyph(base)
        if baseGlyph is None:
            raise FontServiceError(f"Glyph not found: {base!r}")
        parsed = []
        for mark in marks:
            mark = {"name": mark} if isinstance(mark, str) else dict(mark)
            unknown = set(mark) - {"name", "anchor", "x", "y"}
            if unknown or "name" not in mark:
                raise FontServiceError(
                    "A mark is a glyph name, or an object with 'name' and optionally "
                    "'anchor', 'x' and 'y'."
                )
            markGlyph = await handler.getGlyph(mark["name"])
            if markGlyph is None:
                raise FontServiceError(f"Glyph not found: {mark['name']!r}")
            if glyphName in (mark["name"], base):
                raise FontServiceError("A glyph can't be a component of itself.")
            parsed.append(
                (mark, markGlyph, await self._decomposedLayers(handler, markGlyph))
            )

        baseLayers = await self._decomposedLayers(handler, baseGlyph)
        fontSources = await handler.getSources() or {}
        # In-between masters are for the shape of the base; it brings them along
        sources = [
            replace(s, customData={})
            for s in baseGlyph.sources or []
            if not s.inactive
            and not getattr(fontSources.get(s.locationBase), "isSparse", False)
        ]
        layers, placement = {}, {}
        for source in sources:
            layerName = source.layerName
            drawnBase = baseLayers[layerName]
            anchors = {a.name: (a.x, a.y) for a in drawnBase.anchors or []}
            baseInk = picture.inkBounds(drawnBase.path)
            components = [Component(name=base)]
            placement[layerName] = []
            for mark, markGlyph, markLayers in parsed:
                markLayer = markLayers[
                    await self._matchingLayerName(
                        handler, baseGlyph, layerName, markGlyph
                    )
                ]
                markAnchors = {a.name: (a.x, a.y) for a in markLayer.anchors or []}
                markInk = picture.inkBounds(markLayer.path)
                dx, dy, how = _placeMark(
                    drawnBase.path,
                    baseInk,
                    anchors,
                    markInk,
                    markAnchors,
                    mark.get("anchor"),
                )
                dx = round(dx + _perMaster(mark.get("x"), layerName, "x"))
                dy = round(dy + _perMaster(mark.get("y"), layerName, "y"))
                components.append(
                    Component(
                        name=mark["name"],
                        transformation=DecomposedTransform(
                            translateX=dx, translateY=dy
                        ),
                    )
                )
                # A next mark can attach to this one
                for name, (ax, ay) in markAnchors.items():
                    if not name.startswith("_"):
                        anchors[name] = (ax + dx, ay + dy)
                info = {"mark": mark["name"], "x": dx, "y": dy, "placedBy": how}
                if baseInk and markInk:
                    above = markInk[1] + markInk[3] > baseInk[1] + baseInk[3]
                    info["gap"] = round(
                        markInk[1] + dy - baseInk[3]
                        if above
                        else baseInk[1] - markInk[3] - dy
                    )
                placement[layerName].append(info)
            layers[layerName] = Layer(
                glyph=StaticGlyph(
                    xAdvance=baseGlyph.layers[layerName].glyph.xAdvance,
                    components=components,
                )
            )
        glyph = VariableGlyph(
            name=glyphName,
            axes=copy.deepcopy(baseGlyph.axes),
            sources=sources,
            layers=layers,
        )
        cps = await self._codepointsFor(handler, glyphName, codepoints)
        result = {
            "font": font,
            "glyph": glyphName,
            "codepoints": cps,
            "placement": placement,
            "note": "'gap' is the space between base and mark. Compare it with the "
            "accented letters the font already has, and draw them side by side.",
            **await self._problems(handler, glyph, cps),
        }
        if dryRun:
            result["dryRun"] = True
            return result
        await self._writeGlyph(handler, glyphName, glyph, cps)
        result["written"] = True
        return result

    # ------------------------------------------------------------------
    # Check
    # ------------------------------------------------------------------

    @fontCall
    async def checkGlyphs(
        self, font: str, glyphs: list[str] | None = None, maxGlyphs: int = 100
    ) -> dict:
        """Problems of the given glyphs, or of all glyphs in the font"""
        handler = self._getHandler(font)
        glyphMap = await handler.getGlyphMap()
        found = {}
        for name in glyphs or sorted(glyphMap):
            glyph = await handler.getGlyph(name)
            problems = (
                ["Not in the font."]
                if glyph is None
                else checks.checkGlyph(
                    glyph,
                    glyphMap,
                    glyphMap.get(name),
                    await self._interpolating(handler, glyph),
                )
            )
            if problems:
                found[name] = problems
        shown = dict(itertools.islice(found.items(), maxGlyphs))
        return {
            "font": font,
            "checked": len(glyphs or glyphMap),
            "ok": not found,
            "problems": shown,
            "truncated": len(found) > len(shown),
        }

    # ------------------------------------------------------------------
    # Kerning
    # ------------------------------------------------------------------

    @fontCall
    async def setKerning(
        self,
        font: str,
        pairs: dict | list | None = None,
        sourceIdentifier: str | None = None,
        groupsSide1: dict | None = None,
        groupsSide2: dict | None = None,
        dryRun: bool = True,
        addToGroupsSide1: dict | None = None,
        addToGroupsSide2: dict | None = None,
    ) -> dict:
        """Set kerning pairs.

        `pairs` is either `{"A / V": -75}` or a list of
        `{"left": "A", "right": "V", "value": -75}`. Existing pairs are
        kept; only the given pairs are written. The value None removes the
        value of a pair at this master.
        """
        self._requireWrites()
        handler = self._getHandler(font)
        parsed = _parsePairs(pairs)
        if not parsed and not any(
            (groupsSide1, groupsSide2, addToGroupsSide1, addToGroupsSide2)
        ):
            raise FontServiceError("No kerning pairs given.")

        old = await handler.getKerning() or {}
        kerning = copy.deepcopy(old)
        tableKey = next(iter(kerning), DEFAULT_KERN_TABLE)
        table = kerning.get(tableKey) or Kerning(
            groupsSide1={}, groupsSide2={}, sourceIdentifiers=[], values={}
        )

        fontSources = await handler.getSources() or {}
        sourceIdentifiers = list(table.sourceIdentifiers or [])
        if sourceIdentifier is None:
            # The kerning table knows its masters: use the first
            sourceIdentifier = next(iter([*sourceIdentifiers, *fontSources]), "default")
        elif sourceIdentifier not in sourceIdentifiers:
            sourceIdentifier = next(
                (
                    identifier
                    for identifier, source in fontSources.items()
                    if sourceIdentifier in (identifier, source.name)
                ),
                None,
            )
            if sourceIdentifier is None:
                raise FontServiceError(
                    f"Unknown master (masters: {sorted(fontSources)})"
                )

        glyphMap = await handler.getGlyphMap()
        groups = []
        for current, replacement, additions in (
            (table.groupsSide1, groupsSide1, addToGroupsSide1),
            (table.groupsSide2, groupsSide2, addToGroupsSide2),
        ):
            side = copy.deepcopy(
                replacement if replacement is not None else current or {}
            )
            for group, names in (additions or {}).items():
                group = group.removeprefix("@")
                members = side.setdefault(group, [])
                members.extend(n for n in names if n not in members)
            _checkGroups(side, glyphMap, current or {})
            groups.append(side)

        unitsPerEm = await handler.getUnitsPerEm()
        for left, right, value in parsed:
            for name, side in ((left, groups[0]), (right, groups[1])):
                known = name[1:] in side if name.startswith("@") else name in glyphMap
                if not known:
                    raise FontServiceError(
                        f"Pair '{left} / {right}': {name!r} is not in the font."
                    )
            if value is not None and (
                not isinstance(value, (int, float))
                or checks.findBadNumber(value)
                or abs(value) > unitsPerEm
            ):
                raise FontServiceError(
                    f"Pair '{left} / {right}': {value!r} is not a kerning value "
                    f"(a number between -{unitsPerEm} and {unitsPerEm})."
                )

        values = copy.deepcopy(table.values or {})
        if parsed and sourceIdentifier not in sourceIdentifiers:
            sourceIdentifiers.append(sourceIdentifier)
        changed = []
        for left, right, value in parsed:
            before = _setKernValue(
                values, left, right, sourceIdentifiers.index(sourceIdentifier), value
            )
            changed.append([left, right, before, value])

        kerning[tableKey] = Kerning(
            groupsSide1=groups[0],
            groupsSide2=groups[1],
            sourceIdentifiers=sourceIdentifiers,
            values=values,
        )
        result = {
            "font": font,
            "table": tableKey,
            "sourceIdentifier": sourceIdentifier,
            "pairsWritten": len(parsed),
            "pairs": {f"{left} / {right}": v for left, right, v in parsed},
        }
        changedGroups = [
            {
                "side": side,
                "group": group,
                "before": a.get(group),
                "after": b.get(group),
            }
            for side, a, b in (
                (1, table.groupsSide1 or {}, groups[0]),
                (2, table.groupsSide2 or {}, groups[1]),
            )
            for group in sorted(a.keys() | b.keys())
            if a.get(group) != b.get(group)
        ]
        if changedGroups:
            result["changedGroups"] = changedGroups
        if dryRun:
            result["dryRun"] = True
            return result
        await self._writeKerning(
            handler,
            kerning,
            {
                "kind": "kerning",
                "table": tableKey,
                "source": sourceIdentifier,
                "pairs": changed,
                "groups": changedGroups,
            },
        )
        result["written"] = True
        return result

    # ------------------------------------------------------------------
    # The way back
    # ------------------------------------------------------------------

    @fontCall
    async def listChanges(self, font: str, maxChanges: int = 20) -> dict:
        """The changes this server made to the font, newest first"""
        changes = self.history.changes(self._resolveFontPath(font))
        return {
            "font": font,
            "count": len(changes),
            "changes": [
                {
                    "id": change["id"],
                    "time": change["time"],
                    "tool": change["tool"],
                    "changed": _describeItems(change["items"]),
                    **(
                        {"undoneBy": change["undoneBy"]}
                        if change.get("undoneBy")
                        else {}
                    ),
                }
                for change in reversed(changes[-max(1, maxChanges) :])
            ],
        }

    @fontCall
    async def undoChanges(
        self,
        font: str,
        steps: int = 1,
        changeId: int | None = None,
        dryRun: bool = True,
        overwrite: bool = False,
    ) -> dict:
        """Undo the last `steps` changes, or one change by its id.

        What someone else changed since then is kept: then nothing is undone,
        unless `overwrite` is set. An undo is a change too, so it can be undone
        by its id.
        """
        self._requireWrites()
        handler = self._getHandler(font)
        fontPath = self._resolveFontPath(font)
        if changeId is not None:
            change = self.history.load(fontPath, changeId)
            if change is None:
                raise FontServiceError(f"There is no change {changeId} for this font.")
            if change.get("undoneBy"):
                raise FontServiceError(
                    f"Change {changeId} was undone already, by change "
                    f"{change['undoneBy']}. Undo that one to bring it back."
                )
            todo = [change]
        else:
            if steps < 1:
                raise FontServiceError("steps must be 1 or more.")
            todo = [
                change
                for change in reversed(self.history.changes(fontPath))
                if not change.get("undoneBy") and change["tool"] != "undoChanges"
            ][:steps]
            if not todo:
                raise FontServiceError("There is nothing to undo.")

        # Work out the result first, so that a conflict leaves everything as it is
        plan = _UndoPlan(self, handler)
        await plan.setup()
        for change in todo:
            for item in reversed(change["items"]):
                await plan.revert(item)
        result = {
            "font": font,
            "undoes": [
                {
                    "id": change["id"],
                    "tool": change["tool"],
                    "changed": _describeItems(change["items"]),
                }
                for change in todo
            ],
        }
        if plan.conflicts and not overwrite:
            if not dryRun:
                raise FontServiceError(
                    "Nothing was undone: "
                    f"{', '.join(plan.conflicts)} changed after that, probably by the "
                    "person in the app. Ask them, or pass overwrite=True to undo anyway."
                )
            result["conflicts"] = plan.conflicts
        if dryRun:
            result["dryRun"] = True
            return result
        await plan.write()
        for change in todo:
            self.history.markUndone(
                fontPath, change["id"], _currentChange.get().data["id"]
            )
            # Undoing an undo brings the first change back
            for undone in change.get("undoes", []):
                self.history.markUndone(fontPath, undone, None)
        current = _currentChange.get()
        current.data["undoes"] = [change["id"] for change in todo]
        if current.data["id"] is not None:
            current.save()
        result["written"] = True
        return result


class _UndoPlan:
    def __init__(self, service, handler):
        self.service = service
        self.handler = handler
        self.conflicts: list[str] = []
        self.glyphs: dict[str, tuple[VariableGlyph | None, list[int], Any]] = {}
        self.hashes: dict[str, str | None] = {}
        self.sources = None
        self.sourceItems: list[dict] = []
        self.kerningItems: list[dict] = []
        self.kerningChanged = False

    async def setup(self) -> None:
        self.glyphMap = await self.handler.getGlyphMap()
        self.kerning = copy.deepcopy(await self.handler.getKerning() or {})

    async def revert(self, item: dict) -> None:
        await getattr(self, "_revert_" + item["kind"])(item)

    async def _revert_glyph(self, item: dict) -> None:
        name = item["glyph"]
        if name not in self.hashes:
            self.hashes[name] = _hashGlyph(
                await self.handler.getGlyph(name), self.glyphMap.get(name)
            )
        # Without "after", the write was interrupted: put back what was there
        if "after" in item and self.hashes[name] != item["after"]:
            self._conflict(name)
        before = (
            structure(item["before"], VariableGlyph).convertToPackedPaths()
            if item["before"] is not None
            else None
        )
        self.glyphs[name] = (before, item["codepoints"], item.get("info"))
        self.hashes[name] = _hashGlyph(before, item["codepoints"])

    async def _revert_source(self, item: dict) -> None:
        if self.sources is None:
            self.sources = dict(await self.handler.getSources() or {})
        source = self.sources.get(item["identifier"])
        current = unstructure(source) if source is not None else None
        if current != item["after"]:
            self._conflict(f"master {item['identifier']}")
        if item.get("before") is None:
            self.sources.pop(item["identifier"], None)
        else:
            self.sources[item["identifier"]] = structure(item["before"], FontSource)
        self.sourceItems.append(
            {**item, "after": item.get("before"), "before": item["after"]}
        )

    async def _revert_kerning(self, item: dict) -> None:
        self.kerningChanged = True
        table = self.kerning.get(item["table"])
        if table is None:
            table = self.kerning[item["table"]] = Kerning({}, {}, [], {})
        if item["source"] not in table.sourceIdentifiers:
            table.sourceIdentifiers.append(item["source"])
        index = table.sourceIdentifiers.index(item["source"])
        for left, right, before, after in reversed(item["pairs"]):
            if _setKernValue(table.values, left, right, index, before) != after:
                self._conflict(f"kerning {left} / {right}")
        for group in item["groups"]:
            groups = table.groupsSide1 if group["side"] == 1 else table.groupsSide2
            if groups.get(group["group"]) != group["after"]:
                self._conflict(f"kerning group {group['group']}")
            if group["before"] is None:
                groups.pop(group["group"], None)
            else:
                groups[group["group"]] = group["before"]
        self.kerningItems.append(
            {
                **item,
                "pairs": [
                    [a, b, after, before] for a, b, before, after in item["pairs"]
                ],
                "groups": [
                    {**g, "before": g["after"], "after": g["before"]}
                    for g in item["groups"]
                ],
            }
        )

    def _conflict(self, what: str) -> None:
        if what not in self.conflicts:
            self.conflicts.append(what)

    async def write(self) -> None:
        service, handler = self.service, self.handler
        for name, (glyph, codepoints, info) in self.glyphs.items():
            if glyph is not None:
                await service._writeGlyph(handler, name, glyph, codepoints)
                backend = handler.writableBackend
                infos = await backend.getGlyphInfos()
                if info and not infos.get(name) and hasattr(backend, "putGlyphInfos"):
                    await backend.putGlyphInfos({**infos, name: info})
                    if hasattr(backend, "flush"):
                        backend.flush()
                    service._noteOwnWrites()
                    handler.localData.pop("glyphInfos", None)
            elif await handler.getGlyph(name) is not None:
                await service._removeGlyph(handler, name)
        for item in self.sourceItems:
            await service._writeSources(handler, self.sources, item)
        for item in self.kerningItems:
            await service._writeKerning(handler, self.kerning, item)


def _defaultLocation(instancer: FontInstancer) -> dict[str, float]:
    """The default location in source space, like the locations of the masters"""
    return {
        axis.name: axis.defaultValue
        for axis in mapAxesFromUserSpaceToSourceSpace(instancer.fontAxes)
    }


def _describeItems(items: list[dict]) -> list[str]:
    result = []
    for item in items:
        if item["kind"] == "glyph":
            result.append(item["glyph"])
        elif item["kind"] == "kerning":
            pairs = [f"{left} / {right}" for left, right, *_ in item["pairs"]]
            more = f" and {len(pairs) - 5} more" if len(pairs) > 5 else ""
            result.append(f"kerning {', '.join(pairs[:5])}{more}".strip())
        else:
            result.append(f"master {item['identifier']}")
    return result


def _setKernValue(values: dict, left: str, right: str, index: int, value):
    """Set the value and return the one that was there"""
    rightMap = values.setdefault(left, {})
    sourceValues = list(rightMap.get(right, []))
    sourceValues.extend([None] * (index + 1 - len(sourceValues)))
    before = sourceValues[index]
    sourceValues[index] = value
    if any(v is not None for v in sourceValues):
        rightMap[right] = sourceValues
    else:
        rightMap.pop(right, None)
        if not rightMap:
            del values[left]
    return before


def _parsePairs(pairs) -> list[tuple[str, str, float | None]]:
    parsed: list[tuple[str, str, float | None]] = []
    if isinstance(pairs, dict):
        for key, value in pairs.items():
            left, _, right = str(key).partition("/")
            parsed.append((left.strip(), right.strip(), value))
    elif isinstance(pairs, list):
        for item in pairs:
            if not isinstance(item, dict) or not {"left", "right"} <= set(item):
                raise FontServiceError(
                    "Kerning pairs must be objects with 'left', 'right' and 'value'."
                )
            parsed.append((str(item["left"]), str(item["right"]), item.get("value")))
    elif pairs is not None:
        raise FontServiceError("pairs must be a dict or a list of pair objects.")
    return parsed


def _checkGroups(groups: dict, glyphMap: dict, old: dict) -> None:
    owner: dict[str, str] = {}
    for group, names in groups.items():
        for name in names:
            if name in owner:
                raise FontServiceError(
                    f"{name!r} can't be in two groups: {owner[name]!r} and {group!r}."
                )
            owner[name] = group
            if name not in glyphMap and name not in old.get(group, []):
                raise FontServiceError(f"Group {group!r}: {name!r} is not in the font.")


def _tidy(value: float) -> float:
    rounded = round(value)
    return rounded if abs(value - rounded) < 1e-3 else round(value, 3)


def _spacing(path: PackedPath, staticGlyph: StaticGlyph) -> list[float | None]:
    ink = picture.inkBounds(path)
    advance = staticGlyph.xAdvance
    if ink is None:
        return [None, None, advance]
    return [_tidy(round(ink[0], 2)), _tidy(round((advance or 0) - ink[2], 2)), advance]


def _moveGlyph(glyph: StaticGlyph, dx: float) -> StaticGlyph:
    """Move all that is in the glyph; the advance width stays"""
    if not dx:
        return glyph
    path = glyph.path.asPackedPath()
    changes: dict[str, Any] = dict(
        path=replace(
            path,
            coordinates=type(path.coordinates)(
                [
                    _tidy(v + dx) if not i % 2 else v
                    for i, v in enumerate(path.coordinates)
                ]
            ),
        ),
        components=[
            replace(
                c,
                transformation=replace(
                    c.transformation, translateX=_tidy(c.transformation.translateX + dx)
                ),
            )
            for c in glyph.components or []
        ],
        anchors=[replace(a, x=_tidy(a.x + dx)) for a in glyph.anchors or []],
        guidelines=[
            replace(g, x=_tidy(g.x + dx)) if g.angle else g
            for g in glyph.guidelines or []
        ],
    )
    if glyph.backgroundImage is not None:
        image = glyph.backgroundImage
        changes["backgroundImage"] = replace(
            image,
            transformation=replace(
                image.transformation, translateX=image.transformation.translateX + dx
            ),
        )
    return replace(glyph, **changes)


def _perMaster(value, layerName: str, what: str) -> float:
    if isinstance(value, dict):
        value = value.get(layerName, 0)
    if value is None:
        return 0
    if not isinstance(value, (int, float)) or checks.findBadNumber(value):
        raise FontServiceError(
            f"'{what}' of a mark must be a number, or one per master."
        )
    return value


def _placeMark(basePath, baseInk, baseAnchors, markInk, markAnchors, anchorName):
    """Return (dx, dy, how)"""
    if anchorName is not None:
        name = anchorName.removeprefix("_")
        if name not in baseAnchors or "_" + name not in markAnchors:
            raise FontServiceError(
                f"No anchor pair {name!r} / {'_' + name!r}: base has "
                f"{sorted(baseAnchors)}, mark has {sorted(markAnchors)}."
            )
        names = [name]
    else:
        names = sorted(
            n[1:] for n in markAnchors if n.startswith("_") and n[1:] in baseAnchors
        )
    if names:
        bx, by = baseAnchors[names[0]]
        mx, my = markAnchors["_" + names[0]]
        return bx - mx, by - my, f"anchor {names[0]}"
    if baseInk is None or markInk is None:
        return 0, 0, "as drawn"
    # The middle of the mark over the middle of the part of the base next to it: the
    # apex of an A, the arm of an E, the bowl of a C.
    above = markInk[1] + markInk[3] > baseInk[1] + baseInk[3]
    height = baseInk[3] - baseInk[1]
    y = baseInk[3] - 0.04 * height if above else baseInk[1] + 0.04 * height
    ink = picture.cuts(basePath, y, True) or [[baseInk[0], baseInk[2]]]
    center = (ink[0][0] + ink[-1][1]) / 2
    return center - (markInk[0] + markInk[2]) / 2, 0, "center"
