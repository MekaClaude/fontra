import { ObservableController } from "./observable-object.ts";

export const applicationSettingsController = new ObservableController({
  clipboardFormat: "glif",
  rectSelectLiveModifierKeys: false,
  glyphSourcesSortOptions: "by-axis-value",
  alwaysShowGlobalAxesInComponentLocation: false,
  sortComponentLocationGlyphAxes: true,
  disableAdHocMarks: false,
  shapingDebuggerShowIneffectiveItems: false,
  editorLayout: "studio", // studio, classic
  toolsMenuPosition: "top",
  snapping: true,
  snapToMetrics: true, // line metrics, overshoot and side bearings
  snapToPoints: true,
  snapToGuides: true,
  shapeCoachHiddenKinds: [], // findings the user does not want to see
  showAllTools: false,
  outputGlyphsShowKerningForAdvance: true,
  arrowKeyNudgeValue: 1,
  arrowKeyNudgeValueShift: 10,
  arrowKeyNudgeValueShiftControl: 100,
  automaticVersions: true, // save versions of a font while working on it
  plugins: [],
  physicalUnitScale: 1.0, // This scaling value calibrates the "Size" field of "Text layout options"
  pinEditingGlyphSide: "center", // left, center, right
});

export const applicationSettings = applicationSettingsController.model;

applicationSettingsController.synchronizeWithLocalStorage(
  "fontra-application-settings-"
);
