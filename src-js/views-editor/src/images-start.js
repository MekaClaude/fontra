import "@fontra/core/theme-settings.js";

import { ImagesController } from "@fontra/views-editor/images.js";

async function startApp() {
  window.imagesController = await ImagesController.fromBackend();
}

startApp();
