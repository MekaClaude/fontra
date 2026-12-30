const COURSE_PANEL = "opentype-course";

// Bring a panel in view. toggleSidebar() closes one that is open already.
export function openPanel(editorController, identifier, focus = false) {
  if (editorController.studio) {
    editorController.studio.setOpen(identifier, true, focus);
  } else if (
    !document
      .querySelector(`.sidebar-content[data-sidebar-name="${identifier}"]`)
      ?.classList.contains("selected")
  ) {
    editorController.toggleSidebar(identifier, focus);
  }
}

// Open a lesson of the OpenType Features course. Returns false if that plug-in is off.
export function openCourseLesson(editorController, lessonId) {
  const panel = editorController.getSidebarPanel(COURSE_PANEL);
  if (!panel?.openLesson?.(lessonId)) {
    return false;
  }
  openPanel(editorController, COURSE_PANEL, true);
  return true;
}
