# How people learn type design, and what this app should teach

Date: 2026-12-25. Behind the `sketch-to-release` plug-in.

## What was looked at

48 resources: 10 books, 10 courses, 13 tutorials, 4 practice games, and
references, tools and communities. 30 are free and 2 more are partly free. The
list, with a reason and a link for each, is
`src/fontra/localplugins/sketch-to-release/data/library.json`.

This was a survey made from search results, publisher pages and course pages.
The paid books and courses were not read or taken in full. The lessons are
original text based on common type design practice. They are not a summary of any
one of these works.

Links were checked by script. These refuse automated requests, so their
addresses come from search results and are worth opening once by hand: the
TypeTogether page for "How to create typefaces", Type West at Letterform
Archive, and the Class Central page for the LinkedIn course.

## What the app already had

- **Type Design School**: ten phases and 32 lessons. Strong on ideas, but it does
  not look at the learner's own font.
- **Guided Studio**, inside the School: five steps about automation and export.
- **Fontra Tutorials**, by U+Type: tours of the interface. Left alone.

What was missing was the thread between them: one real font, carried from sketch
to release, with feedback on the way.

## Decisions

1. **A companion, not a second course.** Each stage links to School lessons.
2. **A tiny font early.** Eight letters, exported by stage four.
3. **Spacing before more letters.** It is repaired most cheaply with eight.
4. **Feedback from the open font.** Facts are "to do", judgement is "look".
5. **Paper counts.** Sketch sheets are printed with the font's own lines.
6. **Links, not copies.** Books and courses are recommended, never reproduced.

## Ideas for later

- Show a before and after of the learner's first and latest "adhesion".
- Stages for italics and for scripts other than Latin.
- Export from the browser version, so stage four works without the desktop app.
