"""Font data that a format has no place for.

UFO, Designspace and RoboCJK can't describe everything that Fontra can. The backends
store what is left as "extras", in places that other software ignores and keeps. When
reading, extras are only applied where they still fit the standard data, as other
software may have changed that.
"""

from __future__ import annotations

import json
from copy import deepcopy
from dataclasses import fields
from typing import Any

from fontTools.misc.transform import DecomposedTransform

from ..core.classes import Anchor, Component, Guideline, structure, unstructure

EXTRAS_LIB_KEY = "xyz.fontra.extras"

TRANSFORM_TOLERANCE = 1e-6


def isPlistSafe(value: Any) -> bool:
    # Property lists have no equivalent of None
    if isinstance(value, dict):
        return all(isinstance(k, str) and isPlistSafe(v) for k, v in value.items())
    elif isinstance(value, (list, tuple)):
        return all(isPlistSafe(v) for v in value)
    return value is not None


def splitPlistSafe(data: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Return the items of `data` that can, and those that can't be written to a
    property list.
    """
    safe = {k: v for k, v in data.items() if isPlistSafe(v)}
    return safe, {k: v for k, v in data.items() if k not in safe}


def packExtras(extras: dict[str, Any]) -> dict[str, Any] | str:
    return extras if isPlistSafe(extras) else json.dumps(extras, ensure_ascii=False)


def unpackExtras(extras: dict[str, Any] | str | None) -> dict[str, Any]:
    if not extras:
        return {}
    return json.loads(extras) if isinstance(extras, str) else deepcopy(extras)


def withoutEmpty(data: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in data.items() if v is not None and v not in ({}, [])}


# Anchors, guidelines and components are found back by their index, if the item at that
# index is still about the same thing.


def collectCustomDataByIndex(items: list[Any]) -> dict[str, Any]:
    return {
        str(index): {"name": item.name, "customData": deepcopy(item.customData)}
        for index, item in enumerate(items)
        if item.customData
    }


def _iterMatchingItems(items: list[Any], extras: dict[str, Any]):
    for index, itemExtras in extras.items():
        if int(index) < len(items) and items[int(index)].name == itemExtras["name"]:
            yield items[int(index)], itemExtras


def applyCustomDataByIndex(
    items: list[Anchor] | list[Guideline], extras: dict[str, Any]
) -> None:
    for item, itemExtras in _iterMatchingItems(items, extras):
        item.customData = itemExtras["customData"]


def collectComponentExtras(components: list[Component]) -> dict[str, Any]:
    """Classic components are stored with an affine transformation. More than one
    decomposed transformation can lead to the same affine transformation, but they
    interpolate differently, so keep the original if it would become another one.
    """
    extras = {}
    for index, compo in enumerate(components):
        t = compo.transformation
        compoExtras = {"customData": deepcopy(compo.customData)}
        if not _isSameDecomposed(t, DecomposedTransform.fromTransform(t.toTransform())):
            compoExtras["transformation"] = unstructure(t)
        compoExtras = withoutEmpty(compoExtras)
        if compoExtras:
            extras[str(index)] = {"name": compo.name} | compoExtras
    return extras


def applyComponentExtras(components: list[Component], extras: dict[str, Any]) -> None:
    for compo, compoExtras in _iterMatchingItems(components, extras):
        compo.customData = compoExtras.get("customData", {})
        if "transformation" in compoExtras:
            t = structure(compoExtras["transformation"], DecomposedTransform)
            if all(
                abs(a - b) < TRANSFORM_TOLERANCE
                for a, b in zip(t.toTransform(), compo.transformation.toTransform())
            ):
                compo.transformation = t


def _isSameDecomposed(a: DecomposedTransform, b: DecomposedTransform) -> bool:
    return all(
        abs(getattr(a, f.name) - getattr(b, f.name)) < TRANSFORM_TOLERANCE
        for f in fields(DecomposedTransform)
    )
