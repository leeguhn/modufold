# User guide

- [The screen](#the-screen)
- [Add and edit modules](#add-and-edit-modules)
- [Edit on the template](#edit-on-the-template)
- [Module settings](#module-settings)
- [Save and open designs](#save-and-open-designs)
- [Print, cut and fold](#print-cut-and-fold)
- [If it won't fold](#if-it-wont-fold)
- [Shortcuts](#shortcuts)

## The screen

![The editor with one box selected](images/interface.png)

- **Left:** the tools for adding modules. At the bottom are help (**i**) and
  diagnostics (**gear**), which shows error messages.
- **Middle:** your design. The upright plane is the back half of the sheet and
  the flat one is the front half. Drag the background to orbit.
- **Right:** the inspector. It lists every module; click one to see its
  settings. Undo and redo are at the bottom.
- **Bottom right:** the button that switches between the mesh and kirigami views.
- **Top left:** a small template, filled in once you have pressed **kirigami**.
  Click it to open the full template.
- **Lock:** snapping. While it is dark, sizes and positions snap to a grid of
  2.5% of the sheet.

## Add and edit modules

Click a tool to add a box, staircase, stepped roof, door, arch or window. Doors,
arches and windows are openings: place them on the front of a module, or on the
back wall.

| To | Do this |
| --- | --- |
| Select | Click the module. Shift-click to add or remove one |
| Keep just one of several | Click it |
| Deselect | Click the empty background, away from the paper, or press Esc |
| Resize | Drag a face. It turns yellow when you point at it |
| Resize an opening | Drag one of its edges |
| Move | Select it, then drag an arrow at the bottom centre: red is X, green is Y, blue is Z |
| Scale evenly | Click the magnifier at the bottom left and drag the slider |
| Turn | Choose 0°, 90° or 180° in the inspector |
| Set exact sizes | Type them in the inspector |

This works the same way in the mesh and kirigami views.

The label under the arrows names the module you're about to move. Point at an
arrow and a line in the same colour shows the direction on the module itself,
even when it's inside another one.

X points away from the back wall, Y runs along the fold, and Z points up.

## Edit on the template

![The template with the front of a box highlighted](images/template-edit.png)

The top half of the page is the back wall and the bottom half is the ground. On
the page, X points down, Y points right and Z points up.

| Drag | It changes |
| --- | --- |
| A front panel, up or down | how far the module comes out from the wall (**W**) |
| A top panel, up or down | the height (**H**) |
| A side line, left or right | the length along the fold (**D**) |
| An edge of a door, window or arch | the size of that opening |
| An arrow | the position |

The pattern redraws as you drag. The result is the same as dragging that face in
3D. Click inside an opening to select it. Even scaling isn't available here;
close the template to use it.

## Module settings

- **Staircase, stepped roof:** the number of steps. A roof keeps its
  proportions, so changing its height also changes its width.
- **Window:** the spacing between the four panes.
- **Arch:** switch it to **arcade** for a row of arches, then set the number of
  arches, the pier thickness and the supports.
- **Fold:** the angle the sheet is opened to in the kirigami view. 90° is the
  finished pose.

## Save and open designs

**Download** saves the design as a file, and **import** opens it again. Designs
are not stored in the browser, so download your work before you close the page.
The [`examples/`](../examples) folder has three to start from.

## Print, cut and fold

| Line | Meaning |
| --- | --- |
| Solid | Cut |
| Dashes | Fold away from you. These are the inner corners, where the paper meets the wall, the ground or the next step |
| Dots | Fold towards you. These are the outer edges, such as the front of a roof or a step |

The page shows the side you will see when the design stands up.

**On a printer:** press **print**. Choose A4, portrait, at 100% scale. Stiff
paper or thin card works best.

**On a Cricut:** press **cricut svg** and upload the file to Design Space. Each
kind of line is its own color layer:

1. Set `CUT` to *Basic Cut*.
2. Set the three `SCORE` layers to *Score*.
3. Delete or hide the green `A4_GUIDE` layer; it only marks the page edge.
4. Select everything else and press *Attach*, so the lines stay in place.

**To fold:** make all the cuts first. Crease every fold lightly, then close the
sheet slowly while pushing the building forward from behind. Press it flat once,
and open it to 90°.

## If it won't fold

The editor returns to the mesh view and puts a red mark on the gear. Click the
gear to read the reason.

| Message says | Fix |
| --- | --- |
| *splits the host sheet* | A module runs the full width of the sheet. Shorten it to leave paper at both ends |
| *does not fit inside the host sheet* | The design is too tall or too deep. Make it smaller or move it back |
| *behind the wall or below the ground* | Move the module forward or up |
| *too complex* | Use fewer steps or modules |

## Shortcuts

On a Mac, use Cmd instead of Ctrl.

| Keys | Action |
| --- | --- |
| Ctrl+Z | Undo |
| Ctrl+Y or Ctrl+Shift+Z | Redo |
| Ctrl+C, Ctrl+V | Copy, paste |
| Delete or Backspace | Delete the selection |
| Esc | Deselect, or close the template |
