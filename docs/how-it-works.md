# How it works

## The idea

Your modules are the only thing that is stored. The folded view and the template
are recalculated from them after every change, so the three views can't drift
apart. An edit on the template doesn't move lines on a drawing: it finds the
module face that the line belongs to, and resizes that module.

```text
modules  ->  request (boxes and openings)  ->  engine  ->  folded sheet
   ^                                                  ->  flat template
   |                                                          |
   +------------------------ your edits ----------------------+
```

## The engine

The engine is in `src/engine/`. It has no interface code and runs in a Web
Worker. `engine.ts` runs these steps:

| Step | File | What happens |
| --- | --- | --- |
| 1 | `input.ts` | Checks the request and scales it to A4 |
| 2 | `solid-grid.ts` | Marks which cells of a grid the boxes fill |
| 3 | `projection.ts` | Fills the space back to the wall and down to the ground, so one sheet can cover the shape |
| 4 | `panels.ts` | Collects the front and top faces: the paper you see |
| 5 | `hinges.ts` | Finds the folds between the panels |
| 6 | `fold.ts` | Lays the panels flat, and poses them at the fold angle |
| 7 | `openings.ts` | Cuts the doors, windows and arches |
| 8 | `paper.ts` | Cuts the pop-up out of the A4 sheet |
| 9 | `mesh.ts` | Makes triangles for drawing |

Step 3 is why every design folds from one sheet. Seen from the side, the filled
shape is a staircase from the wall to the ground. Unfolding that staircase gives
a flat strip with no overlaps.

It is also why a template drag has one meaning. Going down the page always means
further from the wall (+X) or lower (-Z), and going across it always means along
the fold (Y).

## The editor

The editor is in `src/editor/`.

| Concern | File |
| --- | --- |
| Events, and the links between everything below | `main.ts` |
| Module records | `editor-state.ts` |
| Module shapes in 3D | `module-scene.ts` |
| The request sent to the engine | `request-builder.ts`, `protocol.ts` |
| Drawing the folded sheet and the template | `result-renderer.ts` |
| Finding the face under a template point | `template-interaction.ts` |
| The Cricut file | `cricut-svg-export.ts` |
| Saving and opening designs | `preset.ts`, `preset-import.ts` |

Dragging a face runs the same code in all three views. It starts in
`beginFaceResize` in `main.ts`.

## Tests

The engine began as a pipeline for Rhino and Grasshopper and was rewritten in
TypeScript. `tests/fixtures/engine/` holds scenes recorded from the Rhino
version, and the tests check that this engine gives the same panels, folds and
paper.

The tests don't drag anything on screen. After changing how editing works, try
it in all three views.
