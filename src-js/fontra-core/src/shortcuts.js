// The rules for short cuts, as plain functions, so that they can be tested without
// a browser. See actions.js for where they are stored and used.
//
// A short cut is { baseKey, commandKey, ctrlKey, metaKey, shiftKey, altKey }.
//
// The keys of the number row are known by their number, also on keyboards that
// need the shift key to type it. On a French keyboard the "1" key types "&", and
// the "6" key types "-". `printedDigitKeys` tells what they type: { "&": "1", … }.

import { commandKeyProperty } from "./utils.ts";

const eventModifiers = ["metaKey", "ctrlKey", "shiftKey", "altKey"];

// "Digit6" -> "6", anything else -> undefined
export function getDigitFromCode(code) {
  return code?.match(/^Digit(\d)$/)?.[1];
}

export function getPrintedDigitKeys(keyboardLayoutMap) {
  const printedDigitKeys = {};
  for (let digit = 0; digit <= 9; digit++) {
    const printed = keyboardLayoutMap?.get(`Digit${digit}`);
    if (printed) {
      printedDigitKeys[printed] = `${digit}`;
    }
  }
  return printedDigitKeys;
}

// The modifiers that an event must have: "command" is another key on a Mac
export function getEventModifiers(shortCut) {
  return Object.fromEntries(
    eventModifiers.map((modifier) => [
      modifier,
      !!shortCut[modifier] ||
        (!!shortCut.commandKey && modifier === commandKeyProperty),
    ])
  );
}

export function matchEventModifiers(shortCut, event) {
  const expected = getEventModifiers(shortCut);
  return eventModifiers.every((modifier) => expected[modifier] === !!event[modifier]);
}

// The items that may belong to a key. What is printed on the key goes first, so
// that Ctrl and the "-" key zooms out on a French keyboard, and "6" still works.
export function getCandidatesForKey(itemsByBaseKey, baseKey, code) {
  const digit = getDigitFromCode(code);
  return [
    ...(itemsByBaseKey[baseKey] ?? []),
    ...(digit !== undefined && digit !== baseKey ? (itemsByBaseKey[digit] ?? []) : []),
  ];
}

// True if the same keys on the keyboard give both short cuts
export function isSameShortCut(shortCutA, shortCutB, printedDigitKeys = {}) {
  if (!shortCutA?.baseKey || !shortCutB?.baseKey) {
    return false;
  }
  const [keyA, keyB] = [shortCutA, shortCutB].map(
    ({ baseKey }) => printedDigitKeys[baseKey] ?? baseKey
  );
  return keyA === keyB && matchEventModifiers(shortCutA, getEventModifiers(shortCutB));
}

// Which other actions use one of these short cuts?
// `shortCutsByAction` is { actionIdentifier: [shortCut, …] }. Returns a list of
// { actionIdentifier, remaining }: `remaining` is what the action keeps if the
// short cut is taken away from it.
export function findShortCutConflicts(
  actionIdentifier,
  shortCuts,
  shortCutsByAction,
  printedDigitKeys = {}
) {
  const conflicts = [];
  for (const [otherIdentifier, otherShortCuts] of Object.entries(shortCutsByAction)) {
    if (otherIdentifier === actionIdentifier) {
      continue;
    }
    const remaining = otherShortCuts.filter(
      (other) =>
        !shortCuts.some((shortCut) => isSameShortCut(shortCut, other, printedDigitKeys))
    );
    if (remaining.length !== otherShortCuts.length) {
      conflicts.push({ actionIdentifier: otherIdentifier, remaining });
    }
  }
  return conflicts;
}

const NUM_MODIFIER_COMBINATIONS = 2 ** eventModifiers.length;

// Short cuts as the user sees them: a list of lists. Usually each list has one
// short cut. A key that works with any modifiers, such as the space bar, has a
// short cut for each combination of modifiers. That is a single list.
export function groupShortCuts(shortCuts) {
  const byKey = new Map();
  for (const shortCut of shortCuts) {
    byKey.set(shortCut.baseKey, [...(byKey.get(shortCut.baseKey) ?? []), shortCut]);
  }
  return [...byKey.values()].flatMap((group) =>
    group.length === NUM_MODIFIER_COMBINATIONS
      ? [group]
      : group.map((shortCut) => [shortCut])
  );
}

// Does a command match what was typed in the search field? All words have to be in
// its name, its topic or its short cuts. A single character is a key, or the start
// of a word in the name.
export function matchesShortCutSearch(query, { title, topic, shortCutLabels }) {
  const labels = shortCutLabels.map((label) => label.toLowerCase());
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 1 && [...words[0]].length === 1) {
    return (
      labels.some((label) => label.endsWith(words[0])) ||
      title
        .toLowerCase()
        .split(/[\s(]+/)
        .some((word) => word.startsWith(words[0]))
    );
  }
  const text = [title.toLowerCase(), topic.toLowerCase(), ...labels].join(" ");
  return words.every((word) => text.includes(word));
}
