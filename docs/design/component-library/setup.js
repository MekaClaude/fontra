// Runs before the components are loaded. __FILES__ has the style sheet and the
// icons that the components ask for by path: see scripts/build-component-library.mjs.

const files = __FILES__;

window.fetch = async (path) =>
  new Response(files[path] ?? "", { status: path in files ? 200 : 404 });

// What the desktop app does for its pages: change the size of the interface
window.fontraPak = {
  setAppearance: ({ interfaceSize }) =>
    (document.documentElement.style.zoom = interfaceSize / 100),
};

// Some older icons, on another grid, are only there for plug-ins that may use them
export const icons = Object.keys(files).filter(
  (path) => path.startsWith("/images/") && files[path].includes(`viewBox="0 0 24 24"`)
);
export const sharedCSS = files["/css/shared.css"];
export const homeIcon =
  "data:image/svg+xml," + encodeURIComponent(files["/images/fontra-icon.svg"]);
