// The canonical learning spine.
//
// This is a copy of `fontra-coach/knowledge/v1/workflow-sequences.json`
// (sequence `workflow-001`). A test compares it against that JSON, so the
// copy cannot silently drift. The extra `lessonIds` and `tourNames` fields
// map each stage onto the existing Type Design School lessons and Fontra
// Tutorials tours; they are the bridge between the three learning surfaces.

export const SPINE_SOURCE = "fontra-coach/knowledge/v1/workflow-sequences.json";

export const LEARNING_SPINE = Object.freeze({
  id: "workflow-001",
  version: "1.0.0",
  name: "Recommended Latin Lowercase Build Order",
  stages: Object.freeze([
    Object.freeze({
      stage: 1,
      name: "Anchors",
      glyphs: Object.freeze(["o", "n"]),
      completionCriteria:
        "o and n spaced and looking balanced together in 'nonn' string",
      unlocks: Object.freeze([2]),
      lessonIds: Object.freeze(["lowercase.foundations"]),
      tourNames: Object.freeze(["editor", "font-info"]),
    }),
    Object.freeze({
      stage: 2,
      name: "DNA Expansion — Reading Method",
      glyphs: Object.freeze(["a", "d", "h", "e", "s", "i"]),
      completionCriteria:
        "Can set real words with available letters; spacing feels consistent",
      unlocks: Object.freeze([3]),
      lessonIds: Object.freeze(["lowercase.agbdpq", "sketching.explore"]),
      tourNames: Object.freeze(["first-font", "font-overview"]),
    }),
    Object.freeze({
      stage: 3,
      name: "Arch Family",
      glyphs: Object.freeze(["m", "u", "r"]),
      completionCriteria: "All consistent with n in arch weight and spacing",
      unlocks: Object.freeze([4]),
      lessonIds: Object.freeze(["lowercase.families"]),
      tourNames: Object.freeze([]),
    }),
    Object.freeze({
      stage: 4,
      name: "Bowl Family",
      glyphs: Object.freeze(["b", "p", "q"]),
      completionCriteria: "All consistent with d in bowl shape",
      unlocks: Object.freeze([5]),
      lessonIds: Object.freeze(["lowercase.agbdpq"]),
      tourNames: Object.freeze([]),
    }),
    Object.freeze({
      stage: 5,
      name: "Diagonal & Difficult",
      glyphs: Object.freeze([
        "v", "w", "x", "y", "z", "g", "f", "t", "j", "k", "l",
      ]),
      completionCriteria:
        "All 26 lowercase letters complete and consistently spaced",
      unlocks: Object.freeze([6]),
      lessonIds: Object.freeze(["lowercase.families", "proofing.contents"]),
      tourNames: Object.freeze([]),
    }),
    Object.freeze({
      stage: 6,
      name: "Capitals",
      glyphs: Object.freeze([
        "H", "O", "A", "E", "S", "I", "N", "P", "D", "V", "B", "C", "F",
        "G", "J", "K", "L", "M", "Q", "R", "T", "U", "W", "X", "Y", "Z",
      ]),
      completionCriteria: "All 26 capitals complete",
      unlocks: Object.freeze([7]),
      lessonIds: Object.freeze(["capitals.references", "capitals.tricky"]),
      tourNames: Object.freeze([]),
    }),
    Object.freeze({
      stage: 7,
      name: "Figures",
      glyphs: Object.freeze([
        "zero", "one", "two", "three", "four", "five", "six", "seven",
        "eight", "nine",
      ]),
      completionCriteria:
        "All 10 figures consistent in weight and spacing",
      unlocks: Object.freeze([]),
      lessonIds: Object.freeze(["capitals.figures"]),
      tourNames: Object.freeze([]),
    }),
  ]),
});

export function getStage(stageNumber) {
  return LEARNING_SPINE.stages.find((stage) => stage.stage === stageNumber) || null;
}

export function stagesForLesson(lessonId) {
  return LEARNING_SPINE.stages.filter((stage) =>
    stage.lessonIds.includes(lessonId)
  );
}

export function stagesForTour(tourName) {
  return LEARNING_SPINE.stages.filter((stage) =>
    stage.tourNames.includes(tourName)
  );
}
