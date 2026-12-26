# Body Explorer

An interactive 3D model of the whole human body. Peel it layer by layer, tap any part to read about it,
remove a part or inspect it alone, cut it open, follow blood through any vessel, pull muscles and bones apart,
and go deeper into tissue, cells and DNA. Male and female versions.

## Layout

- `app/` : the app itself. `index.html`, `style.css`, built `app.js`, source in `app/src/`, 3D models in `app/models/`, part data in `app/data/`.
- `scripts/` : Blender (bpy) scripts that export the anatomy from the Z-Anatomy file and build the part and vessel data.
- `tools/` : Node scripts that simplify and compress the models, and fit the female organs to this body.
- `build.sh` : bundles `app/src/main.js` into `app/app.js` with esbuild (`cd tools && npm install` first).

To run it locally, serve the `app/` folder with any static web server and open it in a browser.

## Sources and licence

- 3D models and labels: **Z-Anatomy**, the libre 3D atlas of anatomy (CC BY-SA 4.0), built on **BodyParts3D**
  (© The Database Center for Life Science, CC BY-SA 2.1 Japan).
- Part descriptions draw on **Wikipedia** (CC BY-SA).
- Female organs, breasts and female body surface: **HuBMAP Human Reference Atlas 3D Reference Object Library**,
  from the Visible Human Project (CC BY 4.0), resized here to fit this body.

The model and text data in `app/models/` and `app/data/` are derived from those sources and are shared under
the same licences (CC BY-SA 4.0 for the Z-Anatomy derived files, CC BY 4.0 for the HuBMAP derived files).

The microscope levels (tissue, cell, DNA) are simplified teaching models drawn by code.
This is a learning tool, not medical advice.
