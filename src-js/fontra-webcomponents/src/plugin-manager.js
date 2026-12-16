import * as html from "@fontra/core/html-utils.js";
import {
  applicationSettings,
  applicationSettingsController,
} from "@fontra/core/application-settings.js";
import { parsePluginBasePath, validatePlugin } from "@fontra/core/plugins.js";
import { SimpleElement, createDomElement } from "@fontra/core/html-utils.js";
import { translate } from "@fontra/core/localization.js";
import "@fontra/web-components/add-remove-buttons.js";
import { dialogSetup, message } from "@fontra/web-components/modal-dialog.js";
import { UIList } from "@fontra/web-components/ui-list.js";

export class PluginManager extends SimpleElement {
  static styles = `
  .plugin-manager {
    margin: 1rem;
    display: grid;
    grid-auto-rows: auto auto;
    grid-gap: .5rem;
  }

  .buttons {
    display: flex;
    gap: 0.2rem;
  }

  .no-plugins {
    padding: 0.4rem 0.2rem;
  }

  .plugin-manager-subtitle {
    font-weight: bold;
    margin-top: 0.5rem;
  }

  .plugin-manager-hint {
    opacity: 0.7;
    font-size: 0.9em;
  }
  `;
  constructor() {
    super();
    this.contentElement = this.shadowRoot.appendChild(html.div());
    this.contentElement.classList.add("plugin-manager");
    this.bundledPluginAddresses = new Set();
    this.pluginList = this._makePluginList();
    this.bundledPluginList = this._makePluginList();
    this.render();
    this.renderPlugins();
    this.pluginList.addEventListener("listSelectionChanged", async (event) => {
      this.addRemoveButton.disableRemoveButton =
        this.pluginList.selectedItemIndex === undefined;
    });
    this._fetchBundledPlugins();
  }

  _makePluginList() {
    const pluginList = new UIList();
    pluginList.minHeight = "5em";
    pluginList.columnDescriptions = [
      {
        key: "enabled",
        title: translate("plugin-manager.column.enabled"),
        width: "2.5em",
        align: "center",
        cellFactory: (item) =>
          html.input({
            type: "checkbox",
            checked: item.enabled !== false,
            title: translate("plugin-manager.column.enabled"),
            onclick: (event) => event.stopPropagation(),
            onchange: (event) => this._setPluginEnabled(item, event.target.checked),
          }),
      },
      {
        key: "address",
        // Not only GitHub repositories: a plug-in can also be a path on the
        // server, such as the plug-ins that are built into the application.
        title: translate("plugin-manager.column.address"),
      },
    ];
    return pluginList;
  }

  async _fetchBundledPlugins() {
    try {
      const response = await fetch("/bundledplugins");
      if (!response.ok) {
        return;
      }
      const info = await response.json();
      this.bundledPlugins = info.plugins || [];
      this.bundledPluginAddresses = new Set(
        this.bundledPlugins.map((plugin) => plugin.address)
      );
      this.renderPlugins();
    } catch (e) {
      console.warn("Could not fetch the bundled plug-ins.", e);
    }
  }

  _setPluginEnabled(item, enabled) {
    const plugins = [...applicationSettings.plugins];
    const index = plugins.findIndex((plugin) => plugin.address === item.address);
    if (index >= 0) {
      const plugin = { ...plugins[index] };
      if (enabled) {
        delete plugin.enabled;
      } else {
        plugin.enabled = false;
      }
      plugins[index] = plugin;
    } else if (enabled) {
      // A bundled plug-in that was never enabled: add it.
      plugins.push({
        address: item.address,
        types: item.types || ["editor"],
      });
    }
    applicationSettings.plugins = plugins;
    this.renderPlugins();
  }

  async promptAddPlugin(text = "") {
    const newPluginPrompt = await dialogSetup(
      translate("plugin-manager.add-plugin-dialog.title"),
      "",
      [
        { title: translate("dialog.cancel"), resultValue: "no", isCancelButton: true },
        {
          title: translate("dialog.create"),
          resultValue: "ok",
          isDefaultButton: true,
          disabled: true,
        },
      ]
    );
    let address = text;
    const pluginContent = html.div(
      {
        style:
          "display: grid; grid-template-columns: auto 1fr; grid-gap: 1rem; align-items: center;",
      },
      [
        html.label(
          { for: `plugin-path` },
          translate("plugin-manager.add-plugin-dialog.label.path")
        ),
        html.input({
          id: "plugin-path",
          autofocus: true,
          type: "text",
          value: text,
          oninput: (event) => {
            address = event.target.value;
            const isEmpty = !address.trim();
            const isButtonDisabled =
              newPluginPrompt.defaultButton.classList.contains("disabled");
            if (!isEmpty && isButtonDisabled) {
              newPluginPrompt.defaultButton.classList.remove("disabled");
            } else if (!isButtonDisabled && isEmpty) {
              newPluginPrompt.defaultButton.classList.add("disabled");
            }
          },
        }),
      ]
    );
    newPluginPrompt.setContent(pluginContent);
    const pluginPromptResult = await newPluginPrompt.run();
    if (pluginPromptResult === "ok") {
      const { pluginInfo, error } = await validatePlugin(parsePluginBasePath(address));
      if (pluginInfo) {
        const types = pluginInfo["entry-points"].map(({ type }) => type);
        const newPlugin = { address, types };
        applicationSettings.plugins = [...applicationSettings.plugins, newPlugin];
        this.renderPlugins();
      } else {
        await message(
          translate("plugin-manager.add-plugin-dialog.warning.title"),
          translate(error)
        );
        return this.promptAddPlugin(address);
      }
    }
  }

  getPluginEnabled(address) {
    const plugin = applicationSettings.plugins.find(
      (plugin) => plugin.address === address
    );
    return !!plugin && plugin.enabled !== false;
  }

  renderPlugins() {
    const userPlugins = applicationSettings.plugins.filter(
      (plugin) => !this.bundledPluginAddresses.has(plugin.address)
    );
    this.pluginList.setItems(userPlugins);

    const bundledPlugins = (this.bundledPlugins || []).map((plugin) => ({
      ...plugin,
      enabled: this.getPluginEnabled(plugin.address),
    }));
    this.bundledPluginList.setItems(bundledPlugins);
  }

  render() {
    const fragment = document.createDocumentFragment();
    fragment.appendChild(html.div({}, [translate("plugin-manager.title")]));
    fragment.appendChild(
      html.div({ class: "plugin-manager-subtitle" }, [
        translate("plugin-manager.user-installed"),
      ])
    );
    fragment.appendChild(this.pluginList);
    fragment.appendChild(
      (this.addRemoveButton = createDomElement("add-remove-buttons", {
        addButtonCallback: () => {
          this.promptAddPlugin();
        },
        removeButtonCallback: () => {
          const selectedPlugin = this.pluginList.getSelectedItem();
          if (!selectedPlugin) {
            return;
          }
          applicationSettings.plugins = applicationSettings.plugins.filter(
            (plugin) => plugin.address !== selectedPlugin.address
          );
          this.renderPlugins();
        },
        disableRemoveButton: true,
      }))
    );
    fragment.appendChild(
      html.div({ class: "plugin-manager-subtitle" }, [
        translate("plugin-manager.bundled"),
      ])
    );
    fragment.appendChild(this.bundledPluginList);
    fragment.appendChild(
      html.div({ class: "plugin-manager-hint" }, [
        translate("plugin-manager.reload-hint"),
      ])
    );
    this.contentElement.appendChild(fragment);
  }
}

customElements.define("plugin-manager", PluginManager);
