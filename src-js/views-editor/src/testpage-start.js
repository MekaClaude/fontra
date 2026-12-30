import "@fontra/core/theme-settings.js";

import { TestPageController } from "@fontra/views-editor/testpage.js";

async function startApp() {
  window.testPageController = await TestPageController.fromBackend();
}

startApp();
