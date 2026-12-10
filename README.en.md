<div align="center">

<img src="docs/icon.svg" width="96" alt="Parça Oturtucu icon">

# Parça Oturtucu

**Join multi-part 3D print models by clicking the faces that should touch; split painted models into printable parts.**<br>
Filament assignments and brush painting in 3MF files are preserved. Parts are laid out on plates by colour, with an assembly guide PDF. Nothing to install; it all runs in the browser.

![Plain JS](https://img.shields.io/badge/plain-HTML_%2B_JS-f0a548?style=flat-square)
![No build](https://img.shields.io/badge/build-none-8fa5b3?style=flat-square)
![three.js r128](https://img.shields.io/badge/three.js-r128-18232b?style=flat-square)
![Language](https://img.shields.io/badge/language-TR_%7C_EN-ff5fae?style=flat-square)

[Türkçe](README.md) · **English**


[**Open the site →**](https://3mfstlbirlestirme.vercel.app)


</div>

## Why it exists
 
Figures from model sites often ship as separate pieces such as a head, arms and eyes. The designer made them to fit together, but in the file they all lie side by side on the plate. Parça Oturtucu ("Part Seater") seats those pieces in place and exports a file that opens as **one object** in the slicer.
 
<p align="center"><img src="docs/how-it-works.svg" width="860" alt="Three steps: parts apart, two faces clicked, the part seated"></p>
<p align="center"><sub><b>1</b> Parts arrive apart · <b>2</b> You click the two faces that should touch · <b>3</b> The smaller one seats onto the larger</sub></p>
## Features
 
| | |
|---|---|
| **Two-click seating** | Click a face on one model, then the face that should touch it on another. Order does not matter; the smaller model moves. |
| **Part to part** | Parts seat onto the body and onto each other. Joined parts move as one group. |
| **Smart face picking** | The selection spreads until it reaches a sharp edge, so flat and gently curved faces are picked whole. |
| **Matching-spot suggestions** | Pick a face and the faces on other models whose area and outline match it light up green; pick a pupil and the socket in the eye white is suggested. |
| **Drag to rotate** | In rotate mode or holding <kbd>Alt</kbd>, drag: the part spins on its own axis and tilts. |
| **Split into pieces** | Breaks a model that arrives as one object into its parts and separate shells; every piece stays where it is. |
| **Multi-point seating** | Click more pairs between two seated parts (a pin tip and a hole floor, say); the part moves to the pose that best fits every point. |
| **Automatic rotation** | The angle is found from the two face outlines. On symmetric faces it warns you and you set it by hand. |
| **Fine-tuning** | Angle, embed depth, sideways and up/down offset, kept per joint. |
| **Split by colour** | Cuts a painted model into parts, one per colour. Cut faces are closed with a smooth cap, and pins and pin holes are added between parts. Shells that don't touch the body (eyes, buttons) become separate parts so nothing floats. |
| **Small colour details** | Colour regions too small to be parts (like an iris) are painted back onto the part after the split. |
| **Interlocking parts** | Small parts buried in each other that can't be fitted one by one (like an eye white and its black outline) are joined into one painted part that prints in one go with AMS. |
| **Part names** | Split parts are named P01 · Body, P02 · Black and so on, and open with these names in the slicer. |
| **Plates** | All on one plate, plates by colour (same colours side by side) or each object on its own plate. Opens as separate plates in Bambu Studio and OrcaSlicer. |
| **Assembly guide (PDF)** | Downloads next to the 3MF. The cover shows the whole model and a parts list; each step shows the part in its colour, earlier parts faded, and an arrow showing where and which way it goes. The order is worked out so no part gets blocked. |
| **Mesh check and repair** | Finds and fixes open edges, holes, flipped faces, duplicate and zero-area triangles, inside-out shells and crumbs. |
| **Lay flat** | Optionally turns separate objects so their largest flat face sits on the plate. |
| **Large files** | Opens 3MFs of hundreds of MB with millions of triangles. |
| **Colour preserved** | In 3MF, each part's filament number and brush painting are carried over exactly. |
| **3MF and STL** | Reads both, writes both. Even when some parts are joined, everything on the plate downloads in one 3MF: joined groups as one object, the rest as separate objects. |
| **Privacy** | Models never leave the browser; nothing is sent to a server. |
| **Two languages** | Turkish and English interface. |
 
## How to use it
 
```mermaid
flowchart LR
    A["Add models<br>3MF or STL"] --> B["Click the first face"]
    B --> C["Click the face that<br>should touch it"]
    C --> D{"Seated<br>correctly?"}
    D -- "Yes" --> E{"More<br>parts?"}
    D -- "Wrong angle or depth" --> F["Fine-tune"]
    F --> E
    E -- "Yes" --> B
    E -- "No" --> G["Download colour 3MF<br>or STL"]
```
 
1. Load your files with **Add models**. Each object inside a 3MF arrives as its own model; the largest becomes the main model and stays put, the rest line up in front of it.
2. Click the mating face on one model, then the face that should touch it on the other.
3. If the parts have several connection points such as pins and holes, click those in pairs too, between the same two parts. Each pair adds a point to the joint and the part re-seats to fit them all.
4. Adjust the angle and embed depth in the **Fine-tune** panel if needed; you can type the angle as well.
5. **Download colour 3MF** or **Download STL**.
### Split by colour

1. Load the painted model and select it in the list.
2. Press **Split by colour**. A large model can take a few minutes.
3. Parts are named P01, P02…; download settings switch to **Plates by colour** and **Assembly guide** on their own.
4. **Download colour 3MF**: the 3MF is for the slicer, `montaj-kilavuzu.pdf` shows how to put the parts together.

Look over the PDF before printing: the assembly order and the joined parts are worked out automatically, and an oddly designed model can produce a step that makes no sense.

### Mouse and keyboard
 
| Gesture | Action |
|---|---|
| Click | Pick a face |
| <kbd>Shift</kbd> + click | Select a part |
| <kbd>Shift</kbd> + drag | Move a free part across the plate |
| Drag | Orbit the camera |
| Wheel | Zoom |
| Right-drag | Pan |
| <kbd>Alt</kbd> + drag | Spin (left/right) and tilt (up/down) the selected part; <kbd>Shift</kbd> for fine steps |
| <kbd>Esc</kbd> | Clear the selection |
 
On a touch screen, use the **Click: face / part** button in the view instead of <kbd>Shift</kbd>.
 
## How colours are preserved
 
Bambu Studio and OrcaSlicer project files store colour in two layers. The tool carries both over untouched; only the positions of the parts change.
 
```mermaid
flowchart TB
    F["3MF file"] --> O1["Object: head"]
    F --> O2["Object: eye"]
    O1 --> P1["Filament number<br><i>the part's base colour</i>"]
    O1 --> P2["Per-triangle painting<br><i>brush-painted regions</i>"]
    O2 --> P3["Filament number"]
    P1 --> M["Joined 3MF<br>one object, many parts"]
    P2 --> M
    P3 --> M
```
 
In the output every part keeps its own filament number and painting. The source file's printer settings are left out by default, so your own printer and filaments stay in the slicer.
 
## Under the hood
 
```mermaid
flowchart LR
    subgraph In["Input"]
      Z["unzip"] --> X["read the model XML"]
    end
    subgraph Scene["Scene"]
      T["Model tree<br><i>a seated part is a child of its host</i>"]
    end
    subgraph Seat["Seating"]
      R["Grow the face<br><i>up to a sharp edge</i>"] --> H["Match centroid and normal"] --> S["Search the rotation<br>from the outlines"]
    end
    subgraph Out["Output"]
      W["Move vertices to final pose"] --> Y["write 3MF or STL"]
    end
    In --> Scene --> Seat --> Scene
    Scene --> Out
```
 
- **Face picking.** Starts at the clicked triangle and spreads across neighbours while the angle between adjacent triangles stays under the threshold, set by the **Edge threshold** slider.
- **Alignment.** The area-weighted centroids of the two faces are matched and their normals turned to face each other. The one remaining freedom, the rotation, is searched as the angle that minimises the distance between the two face outlines.
- **Multi-point seating.** The first pair brings the two faces together and sets the plane. The centres of the later pairs are aligned in that plane by least squares; rotation and offset are fitted to all points together.
- **Model tree.** Each joint maps the child model's coordinates into its parent's. Moving a parent brings its children along; detaching a part only removes that joint.
- **Split by colour.** The model is cut along colour borders, cuts are closed (harmonic membrane), and interlocking parts are opened with flat cuts. Each part is then separated into its shells and crumbs under 0.5 mm³ are dropped.
- **Assembly order.** The model is voxelised and each part is swept in 26 directions to find which parts block it. The model is taken apart from the end (the least blocked part first, along the least obstructed direction); the assembly order is the reverse.
- **Guide pictures.** Drawn off-screen with three.js; each step searches for the angle where the part is most visible. The PDF is written from JPEG pages with no library.
- **File handling.** A 3MF is a zip; it is read and written with the browser's `CompressionStream` and `DecompressionStream`, with no extra library.
## Known limits
 
> [!IMPORTANT]
> The tool does **not perform a true boolean union.** Parts are pushed slightly into each other (0.1 mm by default) and written as separate bodies under one object. Slicers treat overlapping bodies as one solid, but the meshes stay separate in the file.
 
- **No spherical seating.** A ball-shaped part will not be placed correctly into a concave socket, such as an eyeball.
- **3MF support targets the Bambu Studio and OrcaSlicer project format.** Standard 3MF colour groups are not read.
- **A joined model may need more supports.** Parts are usually split so that each prints without them; joining everything is not always the best choice.
- **Models from different files** do not have their filament numbers remapped when joined.
- **Negative parts are not carved in the file.** They show as cavities on screen and you can seat parts inside them, but they are written to the 3MF as negative parts and the slicer does the actual carving. STL output leaves negative parts out.
- **Holes in the source mesh** are carried over as they are; **Check and repair mesh** or the slicer's repair tool can fix them.
- **Split by colour depends on paint.** A single-colour model has nothing to split. Joined small parts can keep edges shared by more than two faces; the slicer fixes these when slicing.
- **Building the guide takes time.** On a large many-part model it adds a few minutes to the download; untick it if you are in a hurry.
- **Download STL** writes all parts into one STL; use 3MF to keep colours and separate parts.
## Roadmap
 
- [ ] Spherical seating (ball and socket)
- [ ] True boolean union
- [ ] Separate STL per part
- [ ] Filament remapping across files
- [ ] Support-need warning before download
- [ ] Reading standard 3MF colour groups
## Setup
 
No build step and no dependencies to install; the files are served as they are.
 
```
index.html        page skeleton
css/style.css     styles and theme colours
js/core.js        geometry, alignment, split by colour, repair, STL and 3MF reading/writing
js/i18n.js        English translations
js/app.js         interface, 3D view, plates and assembly guide
docs/             icon and images
README.md         Turkish
README.en.md      this file
```
 
`js/core.js` does not depend on the browser or three.js, so it can be loaded and tested in Node. When you add interface text, add its English to `js/i18n.js`, keyed by the Turkish text.
 
- **Locally:** double-click `index.html` to open it in a browser, or run `npx serve` in the folder.
- **Vercel:** import the repository, choose "Other" as the framework and deploy with the default settings.
The page loads three.js r128 and its fonts from a CDN, so it needs an internet connection.
 
## Contributing
 
Open an issue for bugs and ideas. When reporting a bug, say which file you used, the order you clicked in and what happened; it makes the fix much faster.
 
