// The Fontra Feature Guide page (/featureguide.html).
//
// Renders FEATURE_GUIDE (feature-guide-data.js) as a searchable list:
// a What's New section, then every entry grouped by category. Search matches
// titles, summaries, usage steps and UI locations; status and category can be
// filtered. Deep links (#feature-<id>) open and highlight an entry, and
// #tutorials shows the features that have a mini tutorial.
//
// A mini tutorial (feature-tutorials.js) can be read here, or started in an open
// editor window, where a card walks through it (mini-tutorial-card.js).

import * as html from "@fontra/core/html-utils.js";
import "@fontra/core/theme-settings.js";
import {
  FEATURE_CATEGORIES as CATEGORIES,
  FEATURE_GUIDE as GUIDE,
  FEATURE_GUIDE_VERSION,
} from "./feature-guide-data.js";
import {
  FEATURE_TUTORIALS,
  TUTORIAL_CHANNEL,
  TUTORIAL_PROGRESS_KEY,
  getTutorial as getEnglishTutorial,
  readTutorialProgress,
  resumeStep,
  runsInEditor,
  setPendingTutorial,
  writeTutorialProgress,
} from "./feature-tutorials.js";
import { ensureLanguageHasLoaded } from "@fontra/core/localization.js";
import { translateDocument, translateText } from "@fontra/core/translate-text.js";

// The statuses and the ids are also English words: translate the texts only
await ensureLanguageHasLoaded;
document.title = translateText("Fontra Feature Guide");
const FEATURE_CATEGORIES = CATEGORIES.map((category) => translateText(category));
const FEATURE_GUIDE = GUIDE.map((entry) => ({
  ...translateDocument(entry),
  id: entry.id,
  status: entry.status,
  related: entry.related,
}));
const getTutorial = (id) => translateDocument(getEnglishTutorial(id));

const STATUSES = ["new", "beta", "stable"];
const STATUS_LABELS = {
  new: translateText("New"),
  beta: translateText("Beta"),
  stable: translateText("Stable"),
};

const state = {
  search: "",
  status: "all",
  category: "all",
  tutorialsOnly: false,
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
    ...(getTutorial(entry.id)?.steps.map((step) => step.text) || []),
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
      .sort(
        ([a, scoreA], [b, scoreB]) => scoreB - scoreA || a.title.localeCompare(b.title)
      )
      .map(([entry]) => entry);
  }
  return FEATURE_GUIDE.filter(
    (entry) =>
      (state.status === "all" || entry.status === state.status) &&
      (state.category === "all" || entry.category === state.category) &&
      (!state.tutorialsOnly || getTutorial(entry.id))
  ).sort((a, b) => a.title.localeCompare(b.title));
}

// ---------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------

// The header is built once and updated in place, so that the control that is
// being used keeps the keyboard focus.
function buildHeader() {
  const chip = (label, isSelected, onclick) => {
    const element = html.button({ class: "guide-chip", type: "button", onclick }, [
      label,
    ]);
    element.updateSelected = () => {
      element.classList.toggle("selected", isSelected());
      element.setAttribute("aria-pressed", isSelected());
    };
    return element;
  };

  headerElement.append(
    html.div({ class: "guide-title-row" }, [
      html.createDomElement("h1", { class: "guide-title" }, [
        translateText("Fontra Feature Guide"),
      ]),
      html.span({ class: "guide-version" }, [
        translateText("as of %0", FEATURE_GUIDE_VERSION),
      ]),
      html.span({ class: "guide-progress", id: "guide-progress" }),
    ]),
    html.input({
      "class": "guide-search",
      "id": "guide-search",
      "type": "search",
      "aria-label": translateText("Search features"),
      "placeholder": translateText("Search features, tools, UI locations…"),
      "oninput": (event) => {
        state.search = event.target.value;
        update();
      },
    }),
    html.div({ class: "guide-filters" }, [
      ...["all", ...STATUSES].map((status) =>
        chip(
          status === "all" ? translateText("All statuses") : STATUS_LABELS[status],
          () => state.status === status,
          () => {
            state.status = status;
            state.search = "";
            update();
          }
        )
      ),
      chip(
        translateText("With a mini tutorial"),
        () => state.tutorialsOnly,
        () => {
          state.tutorialsOnly = !state.tutorialsOnly;
          state.search = "";
          update();
        }
      ),
      html.select(
        {
          "class": "guide-chip",
          "id": "guide-category",
          "aria-label": translateText("Category"),
          "onchange": (event) => {
            state.category = event.target.value;
            state.search = "";
            update();
          },
        },
        [
          html.option({ value: "all" }, [translateText("All categories")]),
          ...FEATURE_CATEGORIES.map((category) =>
            html.option({ value: category }, [category])
          ),
        ]
      ),
      html.span({ class: "guide-count", id: "guide-count", role: "status" }),
    ])
  );
}

function updateHeader() {
  const search = document.getElementById("guide-search");
  if (search.value !== state.search) {
    search.value = state.search;
  }
  document.getElementById("guide-category").value = state.category;
  for (const chip of headerElement.querySelectorAll("button.guide-chip")) {
    chip.updateSelected();
  }
  document.getElementById("guide-count").textContent = translateText(
    "%0 shown",
    visibleEntries().length
  );
  updateTutorialProgress();
}

function update() {
  updateHeader();
  renderMain();
}

// ---------------------------------------------------------------------
// Mini tutorials
// ---------------------------------------------------------------------

function updateTutorialProgress() {
  const progress = readTutorialProgress();
  const ids = Object.keys(FEATURE_TUTORIALS);
  const numDone = ids.filter((id) => progress[id]?.done).length;
  document.getElementById("guide-progress").textContent = translateText(
    "%0 of %1 mini tutorials done",
    numDone,
    ids.length
  );
  for (const element of mainElement.querySelectorAll("[data-tutorial-mark]")) {
    const isDone = !!progress[element.dataset.tutorialMark]?.done;
    element.textContent = isDone
      ? translateText("✓ Tutorial done")
      : translateText("Mini tutorial");
    element.classList.toggle("done", isDone);
  }
  for (const element of mainElement.querySelectorAll("[data-tutorial-start]")) {
    element.textContent = resumeStep(element.dataset.tutorialStart)
      ? translateText("Continue in the editor")
      : translateText("Start in the editor");
  }
  for (const element of mainElement.querySelectorAll("[data-tutorial-done]")) {
    element.checked = !!progress[element.dataset.tutorialDone]?.done;
  }
}

function makeTutorial(entry) {
  const tutorial = getTutorial(entry.id);
  const message = html.createDomElement("p", {
    class: "tutorial-message",
    role: "status",
  });
  const steps = html.createDomElement(
    "ol",
    { class: "tutorial-steps" },
    tutorial.steps.map((step) =>
      html.createDomElement("li", {}, [
        step.text,
        ...(step.tip
          ? [html.div({ class: "tutorial-tip" }, [translateText("Tip: %0", step.tip)])]
          : []),
      ])
    )
  );
  const doneLabel = html.createDomElement("label", { class: "tutorial-done" }, [
    html.input({
      "type": "checkbox",
      "data-tutorialDone": entry.id,
      "onchange": (event) => {
        writeTutorialProgress(entry.id, { step: 0, done: event.target.checked });
        updateTutorialProgress();
      },
    }),
    translateText("I did this tutorial"),
  ]);

  const inEditor = runsInEditor(tutorial);
  return html.section(
    { "class": "tutorial", "aria-label": translateText("Mini tutorial") },
    [
      html.createDomElement("h4", { class: "tutorial-title" }, [
        translateText("Mini tutorial, about %0 min", tutorial.minutes),
      ]),
      html.createDomElement("p", { class: "tutorial-goal" }, [tutorial.goal]),
      ...(inEditor
        ? [
            html.div({}, [
              html.button({
                "class": "tutorial-start",
                "type": "button",
                "data-tutorialStart": entry.id,
                "onclick": () => startInEditor(entry.id, message),
              }),
            ]),
            message,
          ]
        : []),
      html.details({ open: inEditor ? undefined : true }, [
        html.summary({}, [
          translateText("Read the %0 steps here", tutorial.steps.length),
        ]),
        steps,
        doneLabel,
      ]),
    ]
  );
}

const tutorialChannel = new BroadcastChannel(TUTORIAL_CHANNEL);
const EDITOR_REPLY_TIME = 400; // ms

// Ask which editor windows are open, and start in the one used last.
async function startInEditor(id, messageElement) {
  // Only possible right away, while the click still counts as a user action
  window.opener?.focus();

  const request = crypto.randomUUID();
  const editors = [];
  const onReply = ({ data }) => {
    if (data?.type === "editor-here" && data.request === request) {
      editors.push(data);
    }
  };
  tutorialChannel.addEventListener("message", onReply);
  tutorialChannel.postMessage({ type: "find-editor", request });
  await new Promise((resolve) => setTimeout(resolve, EDITOR_REPLY_TIME));
  tutorialChannel.removeEventListener("message", onReply);

  if (editors.length) {
    editors.sort((a, b) => b.lastFocus - a.lastFocus);
    tutorialChannel.postMessage({ type: "start", id, windowId: editors[0].windowId });
    messageElement.textContent = translateText(
      "Started in the window “%0”. Switch to it to follow the steps.",
      editors[0].title
    );
  } else {
    setPendingTutorial(id);
    messageElement.textContent = translateText(
      "No font is open in the editor. Open one within half an hour, and the tutorial starts there."
    );
  }
}

// The editor stores progress too: keep the marks up to date.
window.addEventListener("storage", (event) => {
  if (event.key === TUTORIAL_PROGRESS_KEY) {
    updateTutorialProgress();
  }
});

// ---------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------

function makeBadge(status) {
  return html.span({ class: `feature-badge ${status}` }, [
    STATUS_LABELS[status] || status,
  ]);
}

// `withId` is for the entry that deep links go to: an entry can be on the page
// twice, in What's New and in its category.
function makeCard(entry, { withId = true } = {}) {
  const details = html.details(
    { class: "feature-card", ...(withId ? { id: `feature-${entry.id}` } : {}) },
    [
      html.summary({}, [
        makeBadge(entry.status),
        html.span({ class: "feature-title" }, [entry.title]),
        ...(getTutorial(entry.id)
          ? [html.span({ "class": "tutorial-mark", "data-tutorialMark": entry.id })]
          : []),
        html.span({ class: "feature-category" }, [entry.category]),
      ]),
      html.div({ class: "feature-body" }, [
        html.createDomElement("p", { class: "feature-summary" }, [entry.summary]),
        ...(getTutorial(entry.id) ? [makeTutorial(entry)] : []),
        ...(entry.howToUse
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                translateText("How to use"),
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
                translateText("Intention"),
              ]),
              html.createDomElement("p", {}, [entry.intention]),
            ]
          : []),
        ...(entry.usefulFor
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                translateText("Useful for"),
              ]),
              html.createDomElement(
                "ul",
                {},
                entry.usefulFor.map((item) => html.createDomElement("li", {}, [item]))
              ),
            ]
          : []),
        ...(entry.where
          ? [
              html.createDomElement("h4", { class: "feature-subheading" }, [
                translateText("Where"),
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
                translateText("Related"),
              ]),
              html.div(
                { class: "feature-related" },
                entry.related.map((id) => {
                  const target = FEATURE_GUIDE.find((e) => e.id === id);
                  return html.a(
                    {
                      href: `#feature-${id}`,
                      onclick: (event) => {
                        event.preventDefault();
                        openFeature(id);
                      },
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
  state.tutorialsOnly = false;
  update();
  history.replaceState(null, "", `#feature-${id}`);
  const card = document.getElementById(`feature-${id}`);
  if (card) {
    card.open = true;
    card.classList.add("highlighted");
    card.querySelector("summary").focus({ preventScroll: true });
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => card.classList.remove("highlighted"), 2000);
  }
}

function renderMain() {
  mainElement.innerHTML = "";
  const entries = visibleEntries();
  const isFiltered =
    state.search.trim() ||
    state.status !== "all" ||
    state.category !== "all" ||
    state.tutorialsOnly;

  if (!isFiltered) {
    const newEntries = FEATURE_GUIDE.filter((entry) => entry.status === "new").sort(
      (a, b) => b.since.localeCompare(a.since)
    );
    if (newEntries.length) {
      const whatsNew = html.section({ class: "guide-whats-new" }, [
        html.div({ class: "guide-section-title" }, [translateText("What's new")]),
        ...newEntries.map((entry) => makeCard(entry, { withId: false })),
      ]);
      mainElement.append(whatsNew);
    }
  }

  if (!entries.length) {
    mainElement.append(
      html.div({ class: "guide-empty" }, [
        translateText("No feature matches your search."),
      ])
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
  updateTutorialProgress();
}

// Deep links: #feature-<id> and #tutorials
function applyHash() {
  const hash = location.hash.slice(1);
  if (hash.startsWith("feature-")) {
    openFeature(hash.slice("feature-".length));
  } else if (hash === "tutorials") {
    state.search = "";
    state.status = "all";
    state.category = "all";
    state.tutorialsOnly = true;
    update();
  }
}

window.addEventListener("hashchange", applyHash);

buildHeader();
update();
applyHash();
