# MessOS — Hostel Mess Management System

## Project structure

```text
MessOS/
├── index.html
├── css/
│   └── styles.css
└── js/
    ├── app.js
    ├── config.js
    └── data/
        └── defaultState.js
```

## Run the project

1. Extract this folder.
2. Open it in VS Code.
3. Start `index.html` with the **Live Server** extension (or another local HTTP server).
4. Open the local URL shown by the server.

Do not open the HTML file directly with `file://`; JavaScript ES modules should be served over HTTP.

## What belongs where?

- `index.html`: page structure and existing UI markup.
- `css/styles.css`: project-specific CSS overrides; Tailwind utilities remain loaded from the CDN.
- `js/config.js`: storage key, meal prices, meal timings and cutoff configuration.
- `js/data/defaultState.js`: default menu, attendance, billing and feedback demo data.
- `js/app.js`: application behavior, rendering and interactions.

## Important notes

- This is still a frontend prototype. It stores data in the browser's `localStorage`; it does not yet use a backend or shared database.
- The role switch is a demo UI switch, not secure authentication or authorization.
- The HTML currently uses inline event attributes. `app.js` exposes the corresponding functions on `window` as a compatibility bridge so those controls continue to work after moving to ES modules. A later cleanup can replace these with `addEventListener()`.
- Reset Demo Data restores the prototype's default sample state.
