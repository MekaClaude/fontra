import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import {
  canChangeInterfaceSize,
  clampInterfaceSize,
  INTERFACE_SIZE,
  resetInterfaceSize,
  stepInterfaceSize,
  themeController,
} from "@fontra/core/theme-settings.js";
import { MenuItemDivider, showMenu } from "@fontra/web-components/menu-panel.js";

const SIZES = [80, 90, 100, 110, 125, 150];

// The end of the status bar: how large the interface is, and buttons to change it
export class StudioInterfaceSize {
  constructor() {
    const title = translate("appearance.interface-size");
    this.smaller = makeButton("−", "appearance.interface-size.smaller", () =>
      stepInterfaceSize(-1)
    );
    this.larger = makeButton("+", "appearance.interface-size.larger", () =>
      stepInterfaceSize(1)
    );
    this.value = html.button({
      type: "button",
      class: "studio-interface-size-value",
      title,
      ariaHasPopup: "menu",
      onclick: (event) => {
        const { left, top } = event.currentTarget.getBoundingClientRect();
        showMenu(getMenuItems(), { x: left, y: top });
      },
    });
    this.element = html.div(
      {
        class: "studio-interface-size",
        role: "group",
        ariaLabel: title,
        hidden: !canChangeInterfaceSize(),
      },
      [this.smaller, this.value, this.larger]
    );
    themeController.addKeyListener("interfaceSize", () => this.update());
    this.update();
  }

  update() {
    const size = clampInterfaceSize(themeController.model.interfaceSize);
    this.value.textContent = `${size}%`;
    this.value.ariaLabel = `${translate("appearance.interface-size")}: ${size}%`;
    this.smaller.disabled = size <= INTERFACE_SIZE.min;
    this.larger.disabled = size >= INTERFACE_SIZE.max;
  }
}

function getMenuItems() {
  const { model } = themeController;
  return [
    ...SIZES.map((size) => ({
      title: `${size}%`,
      checked: size === clampInterfaceSize(model.interfaceSize),
      callback: () => (model.interfaceSize = size),
    })),
    MenuItemDivider,
    {
      title: translate("appearance.interface-size.reset"),
      callback: resetInterfaceSize,
    },
  ];
}

function makeButton(label, titleKey, onclick) {
  const title = translate(titleKey);
  return html.button({ type: "button", title, ariaLabel: title, onclick }, [label]);
}
