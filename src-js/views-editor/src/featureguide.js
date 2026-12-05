// The Fontra Feature Guide page (/featureguide.html).
//
// Renders FEATURE_GUIDE (feature-guide-data.js) as a searchable list:
// a What's New section, then every entry grouped by category. Search matches
// titles, summaries, usage steps and UI locations; status and category can be
// filtered. Deep links (#feature-<id>) open and highlight an entry.

import * as html from "@fontra/core/html-utils.js";
import "@fontra/core/theme-settings.js";
import {
  FEATURE_CATEGORIES,
  FEATURE_GUIDE,
  FEATURE_GUIDE_VERSION,
} from "./feature-guide-data.js";

const STATUSES = ["new", "beta", "stable"];
const STATUS_LABELS = { new: "New", beta: "Beta", stable: "Stable" };

const state = {
  search: "",
  status: "all",
  category: "all",
};

const headerElement = document.getElementById("guide-header");
const mainElement = document.getElementById("guide-main");

// ---------------------------------------------------------------------
// Filtering
// ---------------------------------------------------------------------

function searchText(entry) {
  return [
    entry.title,
    entry.summary,
    entry.intention,
    entry.category,
    ...(entry.howToUse || []),
    ...(entry.usefulFor || []),
    ...(entry.where || []),
  ]
    .join("\n")
    .toLowerCase();
}

function scoreEntry(entry, query) {
  if (!query) {
    return 0;
  }
  const title = entry.title.toLowerCase();
  if (title.startsWith(query)) {
    return 3;
  }
  if (title.includes(query)) {
    return 2;
  }
  return searchText(entry).includes(query) ? 1 : -1;
}

function visibleEntries() {
  const query = state.search.trim().toLowerCase();
  if (query) {
    return FEATURE_GUIDE.map((entry) => [entry, scoreEntry(entry, query)])
      .filter(([, score]) => score > 0)
      .sort(([a, scoreA], [b, scoreB]) => scoreB - scoreA || a.title.localeCompare(b.title))
      .map(([entry]) => entry);
  }
  return FEATURE_GUIDE.filter(
    (entry) =>
      (state.status === "all" || entry.status === state.status) &&
      (state.category === "all" || entry.category === state.category)
  ).sort((a, b) => a.title.localeCompare(b.title));
}

// ---------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------

function renderHeader() {
  headerElement.innerHTML = "";
  headerElement.append(
    html.div({ class: "guide-title-row" }, [
      html.createDomElement("h1", { class: "guide-title" }, ["Fontra Feature Guide"]),
      html.span({ class: "guide-version" }, [`as of ${FEATURE_GUIDE_VERSION}`]),
    ]),
    html.input({
      class: "guide-search",
      type: "search",
      placeholder: "Search features, tools, UI locations…",
      value: state.search,
      oninput: (event) => {
        state.search = event.target.value;
        renderMain();
      },
    }),
    html.div({ class: "guide-filters" }, [
      ...["all", ...STATUSES].map((status) =>
        html.button(
          {
            class: `guide-chip${state.status === status ? " selected" : ""}`,
            onclick: () => {
              state.status = status;
              state.search = "";
              renderHeader();
              renderMain();
            },
          },
          [status === "all" ? "All statuses" : STATUS_LABELS[status]]
        )
      ),
      html.select(
        {
          class: "guide-chip",
          onchange: (event) => {
            state.category = event.target.value;
            state.search = "";
            renderMain();
          },
        },
        [
          html.option({ value: "all" }, ["All categories"]),
          ...FEATURE_CATEGORIES.map((category) =>
            html.option(
              { value: category, selected: state.category === category },
              [category]
            )
          ),
        ]
      ),
      html.span({ class: "guide-count" }, [`${visibleEntries().length} shown`]),
    ])
  );
  // The select ignores `selected` on options created after it is attached,
  // so set the value explicitly.
  headerElement.querySelector("select").value = state.category;
}

function makeBadge(status) {
  return html.span({ class: `feature-badge ${status}` }, [
    STATUS_LABELS[status] || status,
  ]);
}

function makeCard(entry, { open = false } = {}) {
  const details = html.details(
    { class: "feature-card", id: `feature-${entry.id}`, open: open ? true : undefined },
    [
      html.summary({}, [
        makeBadge(entry.status),
        html.span({ class: "feature-title" }, [entry.title]),
        html.span({ class: "feature-category" }, [entry.category]),
      ]),
      html.div({ class: "feature-body" }, [
        html.createDomElement("p", { class: "feature-summary" }, [entry.summary]),
        ...(entry.howToUse
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                "How to use",
              ]),
              html.createDomElement(
                "ol",
                {},
                entry.howToUse.map((step) => html.createDomElement("li", {}, [step]))
              ),
            ]
          : []),
        ...(entry.intention
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                "Intention",
              ]),
              html.createDomElement("p", {}, [entry.intention]),
            ]
          : []),
        ...(entry.usefulFor
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                "Useful for",
              ]),
              html.createDomElement(
                "ul",
                {},
                entry.usefulFor.map((item) =>
                  html.createDomElement("li", {}, [item])
                )
              ),
            ]
          : []),
        ...(entry.where
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                "Where",
              ]),
              html.createDomElement(
                "ul",
                { class: "feature-where" },
                entry.where.map((item) => html.createDomElement("li", {}, [item]))
              ),
            ]
          : []),
        ...(entry.related?.length
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                "Related",
              ]),
              html.div(
                { class: "feature-related" },
                entry.related.map((id) => {
                  const target = FEATURE_GUIDE.find((e) => e.id === id);
                  return html.a(
                    {
                      onclick: () => openFeature(id),
                    },
                    [target ? target.title : id]
                  );
                })
              ),
            ]
          : []),
      ]),
    ]
  );
  return details;
}

function openFeature(id) {
  const entry = FEATURE_GUIDE.find((e) => e.id === id);
  if (!entry) {
    return;
  }
  // Clear filters so the target is visible, then open and highlight it.
  state.search = "";
  state.status = "all";
  state.category = "all";
  renderHeader();
  renderMain();
  const card = document.getElementById(`feature-${id}`);
  if (card) {
    card.open = true;
    card.classList.add("highlighted");
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => card.classList.remove("highlighted"), 2000);
  }
}

function renderMain() {
  mainElement.innerHTML = "";
  const entries = visibleEntries();
  const isFiltered = state.search.trim() || state.status !== "all" || state.category !== "all";

  if (!isFiltered) {
    const newEntries = FEATURE_GUIDE.filter((entry) => entry.status === "new");
    if (newEntries.length) {
      const whatsNew = html.section({ class: "guide-whats-new" }, [
        html.div({ class: "guide-section-title" }, ["What's new"]),
        ...newEntries.map((entry) => makeCard(entry, { open: true })),
      ]);
      mainElement.append(whatsNew);
    }
  }

  if (!entries.length) {
    mainElement.append(
      html.div({ class: "guide-empty" }, ["No feature matches your search."])
    );
    return;
  }

  const byCategory = new Map();
  for (const entry of entries) {
    if (!byCategory.has(entry.category)) {
      byCategory.set(entry.category, []);
    }
    byCategory.get(entry.category).push(entry);
  }
  for (const category of FEATURE_CATEGORIES) {
    const categoryEntries = byCategory.get(category);
    if (!categoryEntries) {
      continue;
    }
    mainElement.append(
      html.createDomElement("h2", { class: "guide-section-title" }, [category])
    );
    for (const entry of categoryEntries) {
      mainElement.append(makeCard(entry));
    }
  }
}

// Deep link support: #feature-<id>
function applyHash() {
  const hash = decodeURIComponent(location.hash.replace(/^#/, ""));
  if (hash.startsWith("feature-")) {
    openFeature(hash.slice("feature-".length));
  }
}

window.addEventListener("hashchange", applyHash);

renderHeader();
renderMain();
applyHash();
