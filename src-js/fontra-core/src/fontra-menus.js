import { MenuBar } from "@fontra/web-components/menu-bar.js";
import { MenuItemDivider } from "@fontra/web-components/menu-panel.js";
import { registerActionInfo } from "./actions.js";
import * as html from "./html-utils.js";
import { translate } from "./localization.js";
import {
  assert,
  dumpURLFragment,
  isObjectEmpty,
  readObjectFromURLFragment,
} from "./utils.ts";

const mapMenuItemKeyToFunction = {
  File: getFileMenuItems,
  Font: getFontMenuItems,
  Edit: getEditMenuItems,
  View: getViewMenuItems,
  Glyph: getGlyphMenuItems,
};

export function makeFontraMenuBar(menuItemKeys, viewController) {
  // The icon is the way home. In the desktop app it is in the title bar, except for
  // windows that don't have ours.
  const menuBarArray = [getHomeItem()];

  for (const itemKey of menuItemKeys) {
    const methodName = `get${itemKey}MenuItems`;
    const menu = {
      title: translate(`menubar.${itemKey.toLowerCase()}`),
      getItems: () => {
        return viewController[methodName]
          ? viewController[methodName]()
          : mapMenuItemKeyToFunction[itemKey](viewController);
      },
    };
    menuBarArray.push(menu);
  }

  menuBarArray.push(getSettingsMenu());
  menuBarArray.push(getHelpMenu()); // Help-Menu at the end.
  const menuBar = new MenuBar(menuBarArray);
  showMenusInTitleBar(menuBar);
  return menuBar;
}

function getHomeItem() {
  return {
    title: translate("menubar.home"),
    icon: "/images/fontra-icon.svg",
    callback: () =>
      window.fontraPak?.command
        ? window.fontraPak.command("home")
        : window.open("/", "fontra.home"),
  };
}

// The desktop app shows the names of our menus in the title bar of its window, and
// tells us which one to open. The menus themselves are still ours.
function showMenusInTitleBar(menuBar) {
  const { fontraPak } = window;
  if (!fontraPak?.setMenus) {
    return;
  }
  const menus = menuBar.items
    .map(({ title, getItems }, index) => ({ title, index, getItems }))
    .filter(({ getItems }) => getItems);
  let place = null;
  fontraPak.setMenus(menus.map(({ title }) => title));
  // `positions` is where the names are in the title bar, in pixels of the page
  fontraPak.openMenu = (menuIndex, positions) => {
    if (menuBar.parentElement !== document.body) {
      // Our own bar may be hidden, but the title bar is not
      place = [menuBar.parentElement, menuBar.nextSibling];
      document.body.append(menuBar);
    }
    menuBar.toggleMenuAt(
      menus[menuIndex].index,
      Object.fromEntries(menus.map(({ index }, i) => [index, positions[i]]))
    );
  };
  fontraPak.onInTabChange = (isInTab) => {
    menuBar.closeMenu();
    if (!isInTab && place) {
      place[0].insertBefore(menuBar, place[1]);
      place = null;
    }
  };
  fontraPak.closeMenu = () => menuBar.closeMenu();
  menuBar.onMenuChange = (index) =>
    fontraPak.menuChanged(menus.findIndex((menu) => menu.index === index));
}

function getSettingsMenu() {
  return {
    title: translate("menubar.settings"),
    getItems: () => {
      const menuItems = [
        "shortcuts",
        "theme-settings",
        "display-language",
        "clipboard",
        "editor-behavior",
        "plugins-manager",
        "server-info",
      ];
      const items = menuItems.map((panelID) => ({
        title: translate(`application-settings.${panelID}.title`),
        enabled: () => true,
        callback: () => {
          const url = new URL(window.location);
          const target = "/applicationsettings.html";
          window.open(
            `${target}#${panelID}-panel`,
            url.pathname.includes(target) ? "_self" : "fontra.applicationsettings"
          );
        },
      }));
      // A setting of the desktop app
      return window.fontraPak?.command
        ? [
            ...items,
            MenuItemDivider,
            {
              title: translate("menubar.settings.ai-agents"),
              callback: () => window.fontraPak.command("aiAgents"),
            },
          ]
        : items;
    },
  };
}

function getHelpMenu() {
  return {
    title: translate("menubar.help"),
    getItems: () => {
      return [
        {
          title: translate("menubar.help.feature-guide"),
          enabled: () => true,
          callback: () => {
            window.open("featureguide.html", "fontra.featureguide");
          },
        },
        {
          title: translate("menubar.help.homepage"),
          enabled: () => true,
          callback: () => {
            window.open("https://fontra.xyz/", "fontra.website");
          },
        },
        {
          title: translate("menubar.help.documentation"),
          enabled: () => true,
          callback: () => {
            window.open("https://docs.fontra.xyz", "fontra.documentation");
          },
        },
        {
          title: translate("menubar.help.changelog"),
          enabled: () => true,
          callback: () => {
            window.open("https://fontra.xyz/changelog.html", "fontra.changelog");
          },
        },
        {
          title: "GitHub",
          enabled: () => true,
          callback: () => {
            window.open("https://github.com/fontra", "fontra.github");
          },
        },
        {
          title: "Blog",
          enabled: () => true,
          callback: () => {
            window.open("https://blog.fontra.xyz", "fontra.blog");
          },
        },
        {
          title: "Discord",
          enabled: () => true,
          callback: () => {
            window.open("https://discord.gg/SeZWugEYzd", "fontra.discord");
          },
        },
        ...(window.fontraPak?.canUpdate || window.fontraPak?.viewSource
          ? [MenuItemDivider]
          : []),
        // Only the desktop app can update itself
        ...(window.fontraPak?.canUpdate
          ? [
              {
                title: translate("menubar.help.check-for-updates"),
                callback: () => window.fontraPak.command("checkForUpdates"),
              },
            ]
          : []),
        // For developers. A web browser has its own command for this.
        ...(window.fontraPak?.viewSource
          ? [
              {
                title: translate("menubar.help.view-source"),
                callback: () => window.fontraPak.viewSource(),
              },
            ]
          : []),
      ];
    },
  };
}

// What the desktop app can do from any page
function getDesktopFileMenuItems(versionItems, exportItems) {
  const { command } = window.fontraPak;
  return [
    { title: translate("menubar.file.new"), callback: () => command("new") },
    { title: translate("menubar.file.open"), callback: () => command("open") },
    ...(versionItems.length ? [MenuItemDivider, ...versionItems] : []),
    ...(exportItems.length ? [MenuItemDivider, ...exportItems] : []),
    MenuItemDivider,
    { title: translate("menubar.file.quit"), callback: () => command("quit") },
  ];
}

function getFileMenuItems(viewController) {
  let exportFormats =
    viewController.fontController?.backendInfo.projectManagerFeatures["export-as"] ||
    [];
  const exportItems = [
    {
      title: translate("menubar.file.export-as"),
      getItems: () =>
        exportFormats.map((format) => ({
          actionIdentifier: `action.export-as.${format}`,
        })),
    },
  ];
  const versionItems = viewController.fontController?.canHaveVersions
    ? [
        { actionIdentifier: "action.save-version" },
        { actionIdentifier: "action.version-history" },
        { actionIdentifier: "action.duplicate-font" },
        { actionIdentifier: "action.pack-project" },
      ]
    : [];
  if (window.fontraPak?.command) {
    return getDesktopFileMenuItems(
      versionItems,
      exportFormats.length ? exportItems : []
    );
  }
  if (exportFormats.length > 0 || versionItems.length > 0) {
    return [
      ...versionItems,
      ...(versionItems.length && exportFormats.length ? [MenuItemDivider] : []),
      ...(exportFormats.length ? exportItems : []),
    ];
  } else {
    return [
      {
        title: translate("menubar.file.new"),
        enabled: () => false,
        callback: () => {},
      },
      {
        title: translate("menubar.file.open"),
        enabled: () => false,
        callback: () => {},
      },
    ];
  }
}

function getEditMenuItems() {
  return [
    { actionIdentifier: "action.undo" },
    { actionIdentifier: "action.redo" },
    MenuItemDivider,
    { actionIdentifier: "action.cut" },
    { actionIdentifier: "action.copy" },
    { actionIdentifier: "action.paste" },
    { actionIdentifier: "action.delete" },
    MenuItemDivider,
    { actionIdentifier: "action.select-all" },
    { actionIdentifier: "action.select-none" },
  ];
}

function getViewMenuItems() {
  return [
    { actionIdentifier: "action.zoom-in" },
    { actionIdentifier: "action.zoom-out" },
  ];
}

const fontOverviewInfoKeys = [
  "projectGlyphSetSelection",
  "myGlyphSetSelection",
  "location",
];

function getFontMenuItems(viewController) {
  const menuItems = [
    ["font-overview.title", null],
    ["images.title", null, "images"],
    ["testpage.title", null, "testpage"],
    [undefined, undefined], // divider
    ["font-info.title", "#font-info-panel"],
    ["axes.title", "#axes-panel"],
    ["sources.title", "#sources-panel"],
    ["opentype-feature-code.title", "#opentype-feature-code-panel"],
    ["conditional-substitutions.title", "#conditional-substitutions-panel"],
    ["cross-axis-mapping.title", "#cross-axis-mapping-panel"],
    ["development-status-definitions.title", "#development-status-definitions-panel"],
  ];
  return menuItems.map(([title, panelID, page]) =>
    title
      ? {
          title: translate(title),
          callback: () => {
            if (page) {
              openPage(page, viewController.projectIdentifier);
              return;
            }
            const url = new URL(window.location);
            url.hash = "";
            const openNewTab = !url.pathname.includes("fontinfo") || !panelID;

            if (!panelID) {
              const viewInfo = readObjectFromURLFragment();
              if (viewInfo) {
                const fontOverviewInfo = {};
                for (const key of fontOverviewInfoKeys) {
                  const value = viewInfo[key];
                  if (value) {
                    fontOverviewInfo[key] = value;
                  }
                }
                if (!isObjectEmpty(fontOverviewInfo)) {
                  url.hash = dumpURLFragment(fontOverviewInfo);
                }
              }
              url.pathname = rerouteViewPath(url.pathname, "fontoverview");
            } else {
              url.pathname = rerouteViewPath(url.pathname, "fontinfo");
              url.hash = panelID;
            }

            window.open(
              url.toString(),
              openNewTab
                ? `fontra.${panelID ? "fontinfo" : "fontoverview"}.${
                    viewController.projectIdentifier
                  }`
                : "_self"
            );
          },
        }
      : MenuItemDivider
  );
}

function getGlyphMenuItems() {
  return [];
}

// A page about the whole font, in a tab of its own
function openPage(page, projectIdentifier) {
  const url = new URL(window.location);
  if (url.pathname.endsWith(`/${page}.html`)) {
    return;
  }
  url.hash = "";
  url.pathname = rerouteViewPath(url.pathname, page);
  window.open(url.toString(), `fontra.${page}.${projectIdentifier}`);
}

function rerouteViewPath(path, targetView) {
  return targetView + ".html";
}

// Default action infos

{
  const topic = "0020-action-topics.menu.file";

  registerActionInfo("action.save-version", {
    topic,
    sortIndex: 0,
    defaultShortCuts: [{ baseKey: "s", commandKey: true }],
  });

  registerActionInfo("action.version-history", { topic, sortIndex: 1 });

  registerActionInfo("action.duplicate-font", { topic, sortIndex: 2 });

  registerActionInfo("action.pack-project", { topic, sortIndex: 3 });
}

{
  const topic = "0030-action-topics.menu.edit";

  registerActionInfo("action.undo", {
    topic,
    sortIndex: 0,
    defaultShortCuts: [{ baseKey: "z", commandKey: true, shiftKey: false }],
  });

  registerActionInfo("action.redo", {
    topic,
    defaultShortCuts: [{ baseKey: "z", commandKey: true, shiftKey: true }],
  });

  registerActionInfo("action.cut", {
    topic,
    defaultShortCuts: [{ baseKey: "x", commandKey: true }],
  });

  registerActionInfo("action.copy", {
    topic,
    defaultShortCuts: [{ baseKey: "c", commandKey: true }],
  });

  registerActionInfo("action.copy-glyphname", {
    topic,
    defaultShortCuts: [{ baseKey: "c", commandKey: true, shiftKey: true }],
  });

  registerActionInfo("action.copy-character", {
    topic,
    defaultShortCuts: [
      { baseKey: "c", commandKey: true, shiftKey: true, altKey: true },
    ],
  });

  registerActionInfo("action.paste", {
    topic,
    defaultShortCuts: [{ baseKey: "v", commandKey: true }],
  });

  registerActionInfo("action.delete", {
    topic,
    defaultShortCuts: [
      { baseKey: "Delete" },
      { baseKey: "Delete", altKey: true },
      { baseKey: "Backspace" },
      { baseKey: "Backspace", altKey: true },
    ],
  });

  registerActionInfo("action.select-all", {
    topic,
    defaultShortCuts: [{ baseKey: "a", commandKey: true }],
  });

  registerActionInfo("action.select-none", {
    topic,
    defaultShortCuts: [{ baseKey: "a", commandKey: true, shiftKey: true }],
  });
}

{
  const topic = "0020-action-topics.menu.view";

  registerActionInfo("action.zoom-in", {
    topic,
    titleKey: "zoom-in",
    defaultShortCuts: [
      { baseKey: "+", commandKey: true },
      { baseKey: "=", commandKey: true },
    ],
    allowGlobalOverride: true,
  });

  registerActionInfo("action.zoom-out", {
    topic,
    titleKey: "zoom-out",
    defaultShortCuts: [{ baseKey: "-", commandKey: true }],
    allowGlobalOverride: true,
  });

  registerActionInfo("action.zoom-fit-selection", {
    topic,
    titleKey: "zoom-fit-selection",
    defaultShortCuts: [{ baseKey: "0", commandKey: true }],
    allowGlobalOverride: true,
  });
}
