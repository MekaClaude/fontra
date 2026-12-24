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

// The keys that step through the points of a glyph, or the metrics of a line:
// "." for the next item, "," or shift-tab for the previous one. The tab key by
// itself hides the user interface. Returns 1, -1, or 0 for any other key.
export function getStepDirection(event) {
  if (event.ctrlKey || event.metaKey) {
    return 0;
  }
  switch (event.key) {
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
