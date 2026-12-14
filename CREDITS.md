# Alpha One asset credits

All runtime assets are bundled locally. The maps, geometry, character rigs, fictional equipment, interface graphics, sound synthesis, tree sprite and particle layers were created for this project. Source photographs were cropped, composited, retouched, color graded and compressed for use in the menu. They illustrate fictional locations and characters; no endorsement is implied.

## Original in-game art

- `public/surfaces/` contains seven procedurally generated surface sets: asphalt, concrete panels, corrugated sheet, stucco, brushed steel, wood and leaves. The source recipes are in `scripts/bake-surfaces.mjs`.
- `public/art/kit-*.webp` are renders of the original in-game models, generated with `scripts/bake-armory.mjs`. Their material swatches, markings and optical effects are drawn in code.
- The sky shader adds atmospheric gradients, sunlight and a high-dynamic-range solar disc to the cloud detail from the panoramas below. Road paint, puddle masks, signs and architecture are generated per site.

## Lobby

- Operator: [photograph by Spc. Jordan Worthy](https://commons.wikimedia.org/wiki/File:U_S_Army_Special_Forces_Operators_perform_close-quarters_battle_drills_alongside_Georgian_SOF_partners_(7777035).jpg), public domain (U.S. Army). The composite adds a fictional visor, mask and Alpha One patch.
- Background: [Mountains, forest, fog, mist](https://commons.wikimedia.org/wiki/File:Mountains-forest-fog-mist_(24244093431).jpg) by Pixel.la and [Mist in the trees](https://commons.wikimedia.org/wiki/File:Mist_in_the_trees_-_Public_Domain.jpg) by Lisafern, CC0.
- Blackridge: [Kurobe Dam](https://commons.wikimedia.org/wiki/File:Kurobe_Dam_-_AlpineRoute6289.jpg) by lumoplank, CC0.
- Port Ember: [Cranes in the Port of Algeciras and Gibraltar](https://commons.wikimedia.org/wiki/File:Cranes_in_the_Port_of_Algeciras_and_Gibraltar.jpg) by Wikipek, CC0.
- Sunfall: [San Pedro, La Palma, palm tree against mountains](https://commons.wikimedia.org/wiki/File:San_Pedro,_La_Palma,_palm_tree_against_mountains.jpg) by Gerda Arendt, CC0.

## Scans and skies

[Poly Haven](https://polyhaven.com/license) provides the following under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The diffuse maps were normalized to grayscale; normal maps and tonemapped sky panoramas were converted to WebP.

- [Concrete Floor 03](https://polyhaven.com/a/concrete_floor_03) and [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004).
- [Kloofendal 28d Misty](https://polyhaven.com/a/kloofendal_28d_misty_puresky), [Industrial Sunset](https://polyhaven.com/a/industrial_sunset_puresky) and [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky).

## Third-party software

Three.js uses the MIT license. Lucide uses the ISC license with portions under the MIT license. Anton, Barlow Condensed, IBM Plex Mono and Inter are distributed via Fontsource under the SIL Open Font License 1.1. See the installed packages' `LICENSE` files and `THIRD-PARTY-LICENSES.md` in the production build.
