from types import FunctionType

from . import clipboard, pathops, shapebuilder
from .classes import structure, unstructure
from .path import PackedPath

apiFunctions: dict[str, FunctionType] = {}


def api(func):
    apiFunctions[func.__name__] = func
    return func


@api
def parseClipboard(data):
    return unstructure(clipboard.parseClipboard(data))


@api
def unionPath(path):
    return unstructure(pathops.unionPath(structure(path, PackedPath)))


@api
def subtractPath(pathA, pathB):
    pathA = structure(pathA, PackedPath)
    pathB = structure(pathB, PackedPath)
    return unstructure(pathops.subtractPath(pathA, pathB))


@api
def intersectPath(pathA, pathB):
    pathA = structure(pathA, PackedPath)
    pathB = structure(pathB, PackedPath)
    return unstructure(pathops.intersectPath(pathA, pathB))


@api
def excludePath(pathA, pathB):
    pathA = structure(pathA, PackedPath)
    pathB = structure(pathB, PackedPath)
    return unstructure(pathops.excludePath(pathA, pathB))


@api
def getShapeBuilderRegions(path):
    return unstructure(shapebuilder.getRegions(structure(path, PackedPath)))


@api
def applyShapeBuilder(paths, referenceLayer, regionIndices, operation):
    paths = {name: structure(path, PackedPath) for name, path in paths.items()}
    return unstructure(
        shapebuilder.applyShapeBuilder(paths, referenceLayer, regionIndices, operation)
    )
