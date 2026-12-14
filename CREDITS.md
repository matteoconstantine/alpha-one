# Alpha One asset credits

All runtime assets are bundled locally. The maps, geometry, character rigs, fictional equipment, interface graphics, sound synthesis, tree sprite and particle layers were created for this project. The lobby map photographs were cropped, color graded and compressed to illustrate fictional locations; no endorsement is implied.

## Original in-game art

- `public/surfaces/` contains seven procedurally generated surface sets: asphalt, concrete panels, corrugated sheet, stucco, brushed steel, wood and leaves. The source recipes are in `scripts/bake-surfaces.mjs`.
- `public/art/gear-*.webp` are renders of the original in-game models, generated with `scripts/bake-armory.mjs`. Their material swatches, markings and optical effects are drawn in code.
- The sky shader adds atmospheric gradients, sunlight and a high-dynamic-range solar disc to the cloud detail from the panoramas below. Road paint, puddle masks, signs and architecture are generated per site.

## Lobby

- `public/art/riverside.webp`: original AI-generated portrait of a fictional member of the Allies, created for Alpha One.
- Blackridge: [Kurobe Dam](https://commons.wikimedia.org/wiki/File:Kurobe_Dam_-_AlpineRoute6289.jpg) by lumoplank, CC0.
- Port Ember: [Cranes in the Port of Algeciras and Gibraltar](https://commons.wikimedia.org/wiki/File:Cranes_in_the_Port_of_Algeciras_and_Gibraltar.jpg) by Wikipek, CC0.
- Sunfall: [San Pedro, La Palma, palm tree against mountains](https://commons.wikimedia.org/wiki/File:San_Pedro,_La_Palma,_palm_tree_against_mountains.jpg) by Gerda Arendt, CC0.

## Scans and skies

[Poly Haven](https://polyhaven.com/license) provides the following under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The diffuse maps were normalized to grayscale; normal maps and tonemapped sky panoramas were converted to WebP.

- [Concrete Floor 03](https://polyhaven.com/a/concrete_floor_03) and [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004).
- [Kloofendal 28d Misty](https://polyhaven.com/a/kloofendal_28d_misty_puresky) and [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky).

## Third-party software

Three.js uses the MIT license. Lucide uses the ISC license with portions under the MIT license. Anton, Barlow Condensed, IBM Plex Mono and Inter are distributed via Fontsource under the SIL Open Font License 1.1. See the installed packages' `LICENSE` files and `THIRD-PARTY-LICENSES.md` in the production build.
