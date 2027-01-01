# ModuFold

Guhn Lee, Jaewon You, Haeri Kim, Andrea Bianchi

Design pop-up architecture that folds out of a single A4 sheet.

You build with boxes, stairs, roofs, doors, arches and windows. ModuFold turns
the design into a cut-and-fold pattern that you can print or send to a Cricut.
It runs in your browser: nothing to install and no account.

**[Try it](https://leeguhn.github.io/modufold/)** · [Paper](https://dl.acm.org/doi/full/10.1145/3828643.3858022) · [User guide](docs/guide.md) · [How it works](docs/how-it-works.md)

![The same house as a 3D model, as folded paper, and as a flat template](docs/images/three-views.png)

## One design, three views

| View | What it shows |
| --- | --- |
| **Mesh** | The building as solid blocks |
| **Kirigami** | The same building as one folded sheet, opened to 90° |
| **Template** | The flat A4 pattern, with cut lines and fold lines |

You can edit in any of them. Pull a wall in the 3D model or pull the same wall
on the flat pattern, and the design changes the same way. Doors, windows and
arches resize by their edges in every view.

## Examples

![Three designs, each seen from the front left, the front and the front right](docs/images/examples.png)

Download a design from [`examples/`](examples), then open it with **import**:
[house](examples/house.json), [stair house](examples/stair-house.json),
[arcades](examples/arcades.json).

## Make your first one

1. Open the editor. It starts with one box against the wall.
2. Drag a face of the box to resize it, or an arrow at the bottom
   centre to move it.
3. Add stairs, a roof or a door from the toolbar on the left.
4. Press **kirigami** to see it folded.
5. Click the small sheet at the top left to open the template.
6. Press **print**, or **cricut svg** for a cutting machine.
7. Cut the solid lines and fold the dashed and dotted ones.

The [user guide](docs/guide.md) covers every tool, the shortcuts, cutting and
folding, and what to do when a design won't fold.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm run dev
```

Then open <http://localhost:5177>.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run build` | Builds the site into `dist/`, ready for any static host |
| `npm run bench` | Times the geometry engine on the reference scenes |

## Where things are

| Folder | Contents |
| --- | --- |
| `src/engine/` | Turns modules into panels, folds and the flat pattern |
| `src/editor/` | The interface, the three views, import and export |
| `tests/` | Tests, and the reference scenes the engine is checked against |
| `examples/` | Designs you can import |
| `docs/` | The user guide and an explanation of the engine |

## Limits

- One A4 sheet, folded across the middle.
- Straight blocks turned in steps of 90°. No curved walls or free angles.
- It doesn't check paper strength, so very thin parts may tear.

## Authors and license

Made by Guhn Lee, Jaewon You, Haeri Kim and Andrea Bianchi at
[Make Lab](https://make.kaist.ac.kr), Department of Industrial Design, KAIST.

Released under the [MIT License](LICENSE). You can use, change and share it,
as long as you keep the copyright notice. The Make Lab logo belongs to the lab
and isn't covered by the license.
