import { getRemoteProxy } from "@fontra/core/remote.js";
import { fetchJSON, mapObjectValues } from "./utils.ts";
import { StaticGlyph } from "./var-glyph.js";
import { VarPackedPath } from "./var-path.js";
/** @import { RemoteFont } from "remotefont" */

/**
 * @module fontra/client/core/backend-api
 * @description
 * This module provides a class that can be used to interact with the backend API.
 * The default Fontra backend is the Python-based web server. This class provides
 * an abstraction over the functionality of the web server, so that alternative
 * backends can be used.
 *
 */
class AbstractBackend {
  /**
   * Get a list of projects from the backend.
   * @returns {Promise<string[]>} An array of project names.
   */
  static async getProjects() {}

  /**
   * Parse clipboard data.
   *
   * Returns a glyph object parsed from either a SVG string or an UFO .glif.
   * @param {string} data - The clipboard data.
   * @returns {Promise<StaticGlyph>} - The glyph object, if parsable.
   */
  static async parseClipboard(data) {}

  /**
   * Remove overlaps in a path
   *
   * In this and all following functions, the paths are represented as
   * JSON VarPackedPath objects; i.e. they have `coordinates`, `pointTypes`,
   * `contourInfo`, and `pointAttrbutes` fields.
   *
   * @param {VarPackedPath} path - The first path.
   * @returns {Promise<VarPackedPath>} The union of the two paths.
   */
  static async unionPath(path) {}

  /**
   * Subtract one path from another.
   * @param {VarPackedPath} pathA - The first path.
   * @param {VarPackedPath} pathB - The second path.
   * @returns {Promise<VarPackedPath>} The difference of the two paths.
   */
  static async subtractPath(pathA, pathB) {}

  /**
   * Intersect two paths.
   * @param {VarPackedPath} pathA - The first path.
   * @param {VarPackedPath} pathB - The second path.
   * @returns {Promise<VarPackedPath>} The intersection of the two paths.
   */
  static async intersectPath(pathA, pathB) {}

  /**
   * Exclude one path from another.
   * @param {VarPackedPath} pathA - The first path.
   * @param {VarPackedPath} pathB - The second path.
   * @returns {Promise<VarPackedPath>} The exclusion of the two paths.
   */
  static async excludePath(pathA, pathB) {}

  /**
   * Divide a path into the regions that are formed by its overlapping contours.
   * @param {VarPackedPath} path
   * @returns {Promise<{path: VarPackedPath, filled: boolean}[]>} The regions.
   *   Regions that are not `filled` are enclosed white space, like counters.
   */
  static async getShapeBuilderRegions(path) {}

  /**
   * Merge or erase some of the regions of a path, in one or more layers.
   * @param {Object<string, VarPackedPath>} paths - The paths, by layer name.
   * @param {string} referenceLayer - The layer that `regionIndices` refers to.
   * @param {number[]} regionIndices - Indices into the getShapeBuilderRegions()
   *   result for the reference layer.
   * @param {"merge" | "erase"} operation
   * @returns {Promise<Object<string, VarPackedPath>>} The new paths.
   */
  static async applyShapeBuilder(paths, referenceLayer, regionIndices, operation) {}
}

class PythonBackend extends AbstractBackend {
  static async getProjects() {
    return await fetchJSON("/projectlist");
  }

  static async _callServerAPI(functionName, kwargs) {
    const response = await fetch(`/api/${functionName}`, {
      method: "POST",
      body: JSON.stringify(kwargs),
    });

    const result = await response.json();
    if (result.error) {
      throw new Error(result.error);
    }
    return result.returnValue;
  }

  static async parseClipboard(data) {
    let result = await this._callServerAPI("parseClipboard", { data });
    return result ? StaticGlyph.fromObject(result) : undefined;
  }

  static async unionPath(path) {
    const newPath = await this._callServerAPI("unionPath", { path });
    return VarPackedPath.fromObject(newPath);
  }

  static async subtractPath(pathA, pathB) {
    const newPath = await this._callServerAPI("subtractPath", { pathA, pathB });
    return VarPackedPath.fromObject(newPath);
  }

  static async intersectPath(pathA, pathB) {
    const newPath = await this._callServerAPI("intersectPath", { pathA, pathB });
    return VarPackedPath.fromObject(newPath);
  }

  static async excludePath(pathA, pathB) {
    const newPath = await this._callServerAPI("excludePath", { pathA, pathB });
    return VarPackedPath.fromObject(newPath);
  }

  static async getShapeBuilderRegions(path) {
    const regions = await this._callServerAPI("getShapeBuilderRegions", { path });
    return regions.map(({ path, filled }) => ({
      path: VarPackedPath.fromObject(path),
      filled,
    }));
  }

  static async applyShapeBuilder(paths, referenceLayer, regionIndices, operation) {
    const newPaths = await this._callServerAPI("applyShapeBuilder", {
      paths,
      referenceLayer,
      regionIndices,
      operation,
    });
    return mapObjectValues(newPaths, (path) => VarPackedPath.fromObject(path));
  }

  /**
   *
   * @param {string} projectIdentifier
   * @param {boolean} [readOnly=false] Open the font in read-only mode
   * @returns {Promise<RemoteFont>} Proxy object representing a font on the server.
   */
  static async remoteFont(projectIdentifier, readOnly = false) {
    const protocol = window.location.protocol === "http:" ? "ws" : "wss";
    const readOnlyString = readOnly ? "&read-only=true" : "";
    const wsURL = `${protocol}://${
      window.location.host
    }/websocket?project=${encodeURIComponent(projectIdentifier)}${readOnlyString}`;
    return getRemoteProxy(wsURL, { authorizationToken: getSessionToken() });
  }
}

function getSessionToken() {
  for (const cookie of document.cookie.split(";")) {
    const [name, ...rest] = cookie.trim().split("=");
    if (name === "fontra-session-token") {
      return decodeURIComponent(rest.join("="));
    }
  }
  return undefined;
}

export const Backend = PythonBackend;
