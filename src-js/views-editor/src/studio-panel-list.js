import * as html from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import { getPanelListRows } from "./studio-layout.js";

const DRAG_THRESHOLD = 4; // pixels

// A list of all panels, to turn them on and off, and to put them in order by
// dragging them up and down, or from one side to the other.
export class StudioPanelList {
  constructor(studio) {
    this.studio = studio;
    this.list = html.div({ class: "studio-panel-list-rows" });
    const label = translate("studio.arrange-panels").replace("…", "");
    this.element = html.div(
      { class: "studio-panel-list", role: "dialog", ariaLabel: label, popover: "auto" },
      [html.div({ class: "studio-panel-list-title" }, [label]), this.list]
    );
    document.body.append(this.element);
    // Keys must not end up being shortcuts of the editor, such as those for tools
    this.element.addEventListener("keydown", (event) => event.stopPropagation());
  }

  get isOpen() {
    return this.element.matches(":popover-open");
  }

  open(anchor) {
    this.element.showPopover();
    this.update();
    const rect = anchor.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = this.element;
    const isOnLeft = rect.left < window.innerWidth / 2;
    const left = isOnLeft ? rect.right + 8 : rect.left - offsetWidth - 8;
    const top = Math.min(rect.top, window.innerHeight - offsetHeight - 8);
    this.element.style.left = `${Math.max(8, left)}px`;
    this.element.style.top = `${Math.max(8, top)}px`;
  }

  update() {
    if (!this.isOpen) {
      return;
    }
    const { panels, layout } = this.studio;
    const defaultSides = new Map(
      [...panels].map(([identifier, { side }]) => [identifier, side])
    );
    const rows = getPanelListRows(layout, defaultSides);
    const focused = document.activeElement?.closest?.(
      ".studio-panel-list-row"
    )?.dataset;
    const focusedPart = document.activeElement?.className;

    this.list.replaceChildren(
      ...["left", "right"].flatMap((side) => {
        const heading = html.div({ class: "studio-panel-list-side" }, [
          translate(`studio.side.${side}`),
        ]);
        heading.dataset.side = side;
        return [
          heading,
          ...rows
            .filter((row) => row.side === side)
            .map((row) => this.makeRow(row, panels.get(row.identifier))),
        ];
      })
    );
    if (focused && focusedPart) {
      this.list
        .querySelector(`[data-panel="${focused.panel}"] .${focusedPart}`)
        ?.focus();
    }
  }

  makeRow({ identifier, side, isShown }, { tab, title }) {
    const checkbox = html.input({
      type: "checkbox",
      class: "studio-panel-list-switch",
      role: "switch",
      checked: isShown,
      ariaLabel: title,
      onchange: () => this.studio.setShown(identifier, checkbox.checked),
    });
    const grip = html.button(
      {
        type: "button",
        class: "studio-panel-list-grip",
        ariaLabel: translate("studio.reorder-panel", title),
        onkeydown: (event) => {
          const delta = { ArrowUp: -1, ArrowDown: 1 }[event.key];
          if (delta) {
            event.preventDefault();
            this.step(identifier, delta);
          }
        },
      },
      ["⠿"]
    );
    const row = html.div({ class: "studio-panel-list-row" }, [
      grip,
      tab.firstElementChild.cloneNode(true),
      html.span({ class: "studio-panel-list-name" }, [title]),
      checkbox,
    ]);
    row.classList.toggle("off", !isShown);
    row.dataset.panel = identifier;
    row.dataset.side = side;
    row.addEventListener("pointerdown", (event) => this.startDrag(event, row));
    return row;
  }

  // Where the row is now: its side, and the panel that comes after it
  getPlace(row) {
    let previous = row;
    do {
      previous = previous.previousElementSibling;
    } while (previous && !previous.dataset.side);
    const side = previous?.dataset.side ?? "left";
    const next = row.nextElementSibling;
    return { side, beforeIdentifier: next?.dataset.panel ?? null };
  }

  step(identifier, delta) {
    const row = this.list.querySelector(`[data-panel="${identifier}"]`);
    const other = delta < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (!other || other === this.list.firstElementChild) {
      return;
    }
    this.dropRow(row, delta < 0 ? other : other.nextElementSibling);
  }

  dropRow(row, beforeElement) {
    this.list.insertBefore(row, beforeElement);
    // Rows take the side of what is above them
    const { side, beforeIdentifier } = this.getPlace(row);
    this.studio.arrange(row.dataset.panel, side, beforeIdentifier);
  }

  startDrag(event, row) {
    if (event.button !== 0 || event.target.closest("input")) {
      return;
    }
    const startY = event.clientY;
    const cleanup = new AbortController();
    const options = { signal: cleanup.signal };
    const home = row.nextElementSibling;
    let isDragging = false;

    const finish = () => {
      cleanup.abort();
      row.classList.remove("dragging");
      document.documentElement.classList.remove("studio-dragging");
    };
    window.addEventListener(
      "pointermove",
      (event) => {
        if (!isDragging && Math.abs(event.clientY - startY) < DRAG_THRESHOLD) {
          return;
        }
        isDragging = true;
        row.classList.add("dragging");
        document.documentElement.classList.add("studio-dragging");
        // The others make room at once, so that you see what you get
        const before = [...this.list.children].slice(1).find((element) => {
          const { top, height } = element.getBoundingClientRect();
          return element !== row && event.clientY < top + height / 2;
        });
        if (row.nextElementSibling !== (before ?? null)) {
          this.list.insertBefore(row, before ?? null);
        }
        row.scrollIntoView({ block: "nearest" });
      },
      options
    );
    window.addEventListener(
      "pointerup",
      () => {
        finish();
        if (isDragging) {
          this.dropRow(row, row.nextElementSibling);
        }
      },
      options
    );
    const cancel = () => {
      finish();
      this.list.insertBefore(row, home);
    };
    window.addEventListener("pointercancel", cancel, options);
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape" && isDragging) {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      },
      { ...options, capture: true }
    );
  }
}
