export class BaseTool {
  constructor(editor) {
    this.editor = editor;
    this.canvasController = editor.canvasController;
    this.sceneController = editor.sceneController;
    this.sceneModel = this.sceneController.sceneModel;
    this.sceneSettingsController = editor.sceneSettingsController;
    this.sceneSettings = editor.sceneSettings;
    this.isActive = false;
  }

  setCursor() {
    this.canvasController.canvas.style.cursor = "default";
  }

  activate() {
    this.isActive = true;
    this.setCursor();
  }

  deactivate() {
    this.isActive = false;
  }

  handleKeyDown(event) {
    //
  }

  getContextMenuItems() {
    return [];
  }
}

// Punctuation is somewhere else on every keyboard: on a French one, "." needs the
// shift key, and "[" and "]" need three fingers. So the keys at the places they
// have on an American keyboard work too, whatever is printed on them. The hint
// line shows what that is.
const PUNCTUATION_BY_CODE = {
  Comma: ",",
  Period: ".",
  BracketLeft: "[",
  BracketRight: "]",
};

export function getToolKey(event) {
  return Object.values(PUNCTUATION_BY_CODE).includes(event.key)
    ? event.key
    : (PUNCTUATION_BY_CODE[event.code] ?? event.key);
}

// The keys that step through the points of a glyph, or the metrics of a line:
// "." for the next item, "," or shift-tab for the previous one. The tab key by
// itself hides the user interface. Returns 1, -1, or 0 for any other key.
export function getStepDirection(event) {
  if (event.ctrlKey || event.metaKey) {
    return 0;
  }
  switch (getToolKey(event)) {
    case ".":
      return 1;
    case ",":
      return -1;
    case "Tab":
      return event.shiftKey ? -1 : 0;
  }
  return 0;
}

const MINIMUM_DRAG_DISTANCE = 2;

export async function shouldInitiateDrag(eventStream, initialEvent) {
  // drop events until the pointer moved a minimal distance
  const initialX = initialEvent.pageX;
  const initialY = initialEvent.pageY;

  for await (const event of eventStream) {
    const x = event.pageX;
    const y = event.pageY;
    if (
      Math.abs(initialX - x) > MINIMUM_DRAG_DISTANCE ||
      Math.abs(initialY - y) > MINIMUM_DRAG_DISTANCE
    ) {
      return true;
    }
  }
  return false;
}
