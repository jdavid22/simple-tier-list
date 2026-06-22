# Simple Tier List

A small, fully client-side tier list builder. Drag images onto S–F rows, rename
tiers, and export the result as a PNG or a shareable JSON template. No backend,
no accounts — perfect for static hosting on Netlify.

## Features

- **Add images** — pick files or drag image files straight from your desktop
  onto the pool. Images are downscaled to thumbnails (max 220px) and embedded as
  data URIs, so there are no external links to break and PNG export always works.
- **Drag & drop** ranking between tiers and the unranked pool (powered by
  SortableJS).
- **Editable tier labels and title** — click any label to rename it.
- **Export PNG** — download a screenshot-style image of the tier grid.
- **Export / Import JSON** — save a self-contained template (images included) to
  share with others, who can import it and rank it themselves.
- **Auto-save** to `localStorage`, so your work survives a refresh.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs to dist/
```

## Deploy to Netlify

`netlify.toml` is already configured (`npm run build` → publish `dist/`). Either:

- Connect the repo in the Netlify UI and it builds automatically, or
- `npx netlify deploy --prod` from your machine.

To embed it on an existing site, build and serve the contents of `dist/`, or
host it at a subpath / in an `<iframe>`.

## JSON template format

Exported (and imported) files look like this. `placements` is aligned by index
with `tiers`; `pool` holds unranked items. `src` is a data URI so the file is
self-contained.

```json
{
  "version": 1,
  "title": "Best Pizza Toppings",
  "tiers": [
    { "label": "S", "color": "#ff7f7f" },
    { "label": "A", "color": "#ffbf7f" }
  ],
  "placements": [
    [{ "id": "…", "name": "Pepperoni", "src": "data:image/png;base64,…" }],
    []
  ],
  "pool": [
    { "id": "…", "name": "Pineapple", "src": "data:image/png;base64,…" }
  ]
}
```

To ship a ready-to-rank template, build it in the app, drop everything in the
pool, and **Export JSON** — recipients import it and start dragging.
