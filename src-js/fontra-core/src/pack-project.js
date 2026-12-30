// Make a zip file of the project folder of a font, see projectfolder.py.

import { dialogSetup, message } from "@fontra/web-components/modal-dialog.js";
import * as html from "./html-utils.js";
import { translate } from "./localization.js";

export async function packProject(fontController, { formatSize, showError }) {
  let result;
  try {
    const info = await fontController.versionCommand("getProjectInfo");
    const options = await askPackOptions(info, formatSize);
    if (!options) {
      return;
    }
    result = await fontController.versionCommand("packProject", options);
  } catch (error) {
    await showError(translate("pack-project.failed"), error);
    return;
  }
  const { fileName, folder, size } = result;
  await message(
    translate("pack-project.done"),
    translate("pack-project.done.info", fileName, formatSize(size), folder)
  );
}

async function askPackOptions({ folderName, contents, missingFeatures }, formatSize) {
  const checkbox = (id, checked, onchange) =>
    html.input({ type: "checkbox", id, checked, onchange });
  const notes = checkbox("pack-notes", true, () => {
    // The saved versions have the sketches, too
    versions.disabled = !notes.checked;
    versions.checked &&= notes.checked;
    showContents();
  });
  const versions = checkbox("pack-versions", false, () => showContents());
  // Nobody should send files that they didn't expect
  const list = html.div({
    style: "margin: 0; padding-left: 1.2em; max-height: 9em; overflow: auto;",
  });
  const showContents = () =>
    list.replaceChildren(
      ...contents
        .filter(({ isVersions }) => !isVersions || versions.checked)
        .map(({ name, size }) => html.div({}, [`${name} (${formatSize(size)})`]))
    );
  showContents();
  const row = (input, label) =>
    html.div({ style: "display: flex; gap: 0.5em; align-items: baseline;" }, [
      input,
      html.label({ for: input.id }, [label]),
    ]);

  const dialog = await dialogSetup(translate("pack-project.title"), null, [
    { title: translate("dialog.cancel"), isCancelButton: true },
    { title: translate("pack-project.pack"), isDefaultButton: true, resultValue: true },
  ]);
  dialog.setContent(
    html.div({ style: "display: grid; gap: 0.8em; max-width: 26em;" }, [
      html.div({}, [
        folderName
          ? translate("pack-project.info", folderName)
          : translate("pack-project.info-no-folder"),
      ]),
      html.div({}, [translate("pack-project.contents"), list]),
      ...(missingFeatures.length
        ? [
            html.div({}, [
              translate("pack-project.missing-features", missingFeatures.join(", ")),
            ]),
          ]
        : []),
      row(notes, translate("pack-project.include-notes")),
      row(versions, translate("pack-project.include-versions")),
    ])
  );
  return (await dialog.run())
    ? { includeNotes: notes.checked, includeVersions: versions.checked }
    : null;
}
