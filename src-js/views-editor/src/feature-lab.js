// The practice font and the compiler of the OpenType Features course.
//
// They load at runtime, like the plug-ins do. In the bundle, they could not find their
// translations, which they look up next to their own files.

const COURSE_PATH = "/localplugins/opentype-course";

const [demoFont, lab, playground] = await Promise.all(
  ["demo-font", "lab", "playground"].map(
    (name) => import(/* webpackIgnore: true */ `${COURSE_PATH}/${name}.js`)
  )
);

export const { DEMO_FONT } = demoFont;
export const { drawLine } = playground;
export const { createLab, readOpenFont } = lab;
