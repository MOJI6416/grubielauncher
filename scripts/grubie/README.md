# Grubie, the mascot

Grubie is a puppet: small pixel parts that `src/renderer/src/features/grubie/engine`
puts into poses 15 times a second. Nothing is rotated or scaled, so every angle of a
hand or an object is a drawing of its own in `parts/`.

| Command | What it does |
| --- | --- |
| `node scripts/grubie/build.mjs` | packs `parts/` into `engine/atlas.png` and `engine/sheet.ts` |
| `node scripts/grubie/preview.mjs` | draws the clips into `.stand/grubie` |
| `node scripts/grubie/export.mjs <folder>` | copies the engine to the site (`src/components/grubie`) |
| `node scripts/grubie/strip.mjs <file.png or file.ts>` | the walking strip of the status page (`src/grubie.ts`) |
| `node scripts/grubie/frames.mjs <folder> <clip…>` | transparent frames for stickers and emoji |

Rules the tests hold (`engine/puppet.test.ts`):

- both arms keep one length in every frame: a hand is never farther than 17 pixels
  from its shoulder;
- every clip only uses parts that are in the atlas and stays inside the canvas.

An object he holds is drawn together with the gripping hand as one part
(`parts/holds`); the pose then hides his own hand with `palm: "none"`. Stone uses the
nine greys and the accent the violet ramp of `engine/materials.ts`: these colours are
swapped when he turns to gold or takes the player's accent.

There is only ever one Grubie on the screen. Every `<Grubie>` holds a place for him, and
`solo.ts` decides which of them he takes: a window or a popover before the screen under
it, a new place before an old one, never a place out of sight. The others keep their
size and show their `fallback`, so nothing jumps when he comes back. Stickers in a chat
are pictures and do not count.
