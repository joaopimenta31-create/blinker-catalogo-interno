# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Internal Blinker product catalogue: a static, framework-free web app (UI text and most error messages in European Portuguese) deployed on Vercel (`vercel.json`: `node build.cjs` → `public/`). It opens on a banner per visual catalogue, with the product search always on top.

`PRODUCT.md` records who it is for and under what conditions (one user, on a phone or tablet in front of a customer, in bright light, one-handed, on weak connections). `DESIGN.md` records the visual system. Read them before changing anything the user sees. `.impeccable/` holds the settings of the design tool that maintains both.

## Working with the owner

- Reply in European Portuguese, in plain terms, showing what appears on screen.
- Work directly on `main`; no branches or pull requests. Commit and push only when asked.

## Folders

The root only holds `build.cjs` (the entry point), `vercel.json` and the documentation. Every build step runs with the root as working directory, so file paths inside the steps are written from the root; `require` paths are relative to the requiring file.

| Folder | Contents |
| --- | --- |
| `passos/base/` | unpacking and the first patches (`catalog-build`, `base-build`) |
| `passos/catalogos/` | 1HOURTEC, links from references to catalogue pages, coverage report |
| `passos/pesquisa/` | search steps, including `wahlen-build` and `quick-page-build` |
| `passos/funcionalidades/` | quick view, compare, favourites, customer price, quote |
| `passos/aspeto/` | layout fixes, PWA, theme |
| `src/pesquisa/` | browser code of the search (new and old), its tests |
| `src/funcionalidades/` | browser code of favourites, quote, compare, customer view, quick view; `coverage.html` |
| `src/tema/` | page frame and look |
| `dados/arquivos/` | the `package-NNN.tgz` archives |
| `dados/referencias/` | brand lists, washer tables, page links, `.b64` inputs |
| `recursos/assets/`, `recursos/pwa/` | images, font, app icons and manifest |

Below, build steps are named by file name; find them under `passos/`.

## Commands

There is no `package.json`, dependency install or linter. Plain Node is enough.

```powershell
node build.cjs
```

```powershell
node --test src/pesquisa/search-core.test.cjs
```

Add `--test-name-pattern "brands"` before the file to run a single test.

- **`public/` must not exist before a build.** A second build over an old one fails in `catalog-build.cjs` (`Cannot read properties of undefined (reading 'flatMap')`), because the generated `catalogs/1hourtec/index.json` has `pages` instead of `page_files`. The failed run also leaves `public/` half overwritten, so don't inspect it afterwards.
  Remove it first:

  ```powershell
  Remove-Item -Recurse -Force public
  ```

- A full build takes about a minute. To preview, serve `public/` with any static server.
- Apart from the quick-search tests above, tests are assertions inside the build steps; a throw fails the build. To run the checks up to one stage, run that stage on a clean tree (e.g. `node passos/pesquisa/catalog-search-build.cjs`, from the root): its `require` chain runs every earlier step first. The exceptions are the helpers a stage pulls in (`add-suggestions`, `hourtec`, `multi-search`, `stable-search`, `associate`, `coverage-*`), which don't build their prerequisites. `search-navigation-build.cjs` only does its work when run as the main script, and it, `wahlen-build.cjs`, `word-suggestions-build.cjs` and `pwa-build.cjs` need an already built `public/`, as do `quick-page-build.cjs` and `theme-build.cjs`.

## Architecture

### The base app lives in archives

`index.html`, `catalog.js`, product data, catalogue page images and documents are **not** loose files in the repo. They are inside `dados/arquivos/package-000.tgz` … `package-NNN.tgz`, which `catalog-build.cjs` unpacks into `public/` with its own tar reader, in filename order, so **a later archive overrides an earlier one** (`index.html` appears in many). `recursos/assets/` is then copied over the top. To see the real base HTML or data, build and read `public/`, or unpack the archives. To change data, add the next numbered archive to `dados/arquivos/` (3-digit padding, paths relative to the `public/` root) or add a build step.

### The build is a linear chain of in-place patches

Each step `require`s its predecessor, then rewrites files in `public/` (mostly `index.html`) by exact string or regex replacement. Execution order:

1. `catalog-build` (unpack, validate page images, add `?v=` hashes to scripts)
2. `base-build` (+ `add-suggestions`) → `hourtec` → `multi-search` → `before-compare` (quick view, customer view, `associate`, `coverage-build` → `coverage-report`)
3. `before-favorites` (compare) → `original-build` (favourites, search thumbnails, `stable-search`)
4. `search-previous-build` → `catalog-search-build` → `customer-price-build` → `proposal-build` → `catalog-before-layout`
5. `search-layout` → `footer-layout` → `filter-layout` → `select-sizing` → `previous-build`
6. From `build.cjs`: `search-navigation-build` → `wahlen-build` → `word-suggestions-build` → `pwa-build` → `quick-page-build` → `theme-build`

File names such as `previous-`, `original-` and `before-*` are historical; all of them are live stages.

Consequences when editing:

- **Source text is an API.** Later steps match literal snippets of earlier output, including minified code from the archived HTML and the whole contents of `compare.js`. Changing a runtime `.js` file or an injected string can break a marker several steps later; search the `.cjs` files for the text you are changing.
- Some markers must occur exactly once (`split(...).length === 2`).
- Never edit the archived HTML. Search and page-frame behaviour goes in the source files under `src/pesquisa/` and `src/tema/`; other new patching goes in a new build step. `theme-build.cjs` must stay after every step that adds styles.
- Several steps execute the generated code in `node:vm` against the real product data and assert specific references and result counts (e.g. 438 for `1hourtec`). Data changes can require updating those assertions.
- A step that changes a script in `public/` must also update its `?v=` query in `index.html`. `product-documents.js` uses literal version strings that `associate.cjs` and `coverage-build.cjs` replace in sequence.
- `catalog-build.cjs` hard-requires `data/prices-2026-11-11.json`.

### Which search code actually ships

Search has been replaced in layers, and the earlier layers still run at build time:

- **Engine:** `strict-engine.js` is written over `public/search-engine.js` by `stable-search.cjs`. This discards `multi-search.cjs`'s edits to the engine, so synonyms and ranking changes belong in `strict-engine.js` (`multi-search.cjs`'s edits to `index.html` and `catalog.js` remain).
- **Suggestions UI:** `navigation.js`. `search-navigation-build.cjs` removes the inline picker built by `add-suggestions.cjs` / `stable-picker.js` and patched by `base-build`, `search-previous-build` and `catalog-search-build`, along with the latter's reference-number ranking. Editing those has no visible effect, though their markers and assertions must still pass. `pesquisa-blinker.cjs` now matters only to those intermediate steps.
- **Brands:** 1HOURTEC (`hourtec.cjs`, `hourtec-pages.json`, `multi-search.cjs`) and Wählen (`wahlen-build.cjs`, `wahlen-references.json`) are special-cased in the search loop. `word-suggestions.js` is both the build-time vocabulary builder and the browser script.

### Product search the user sees

The search on the main page has real source files in `src/pesquisa/`. Edit those directly; no patching is involved. `search-core.js` holds the behaviour (fallback when words don't match, typo and metric-size correction, subfamily steps, filters, brand terms) on top of `strict-engine.js`; `page.js` is the DOM layer. `quick-page-build.cjs` appends them to `index.html`. Its brand patterns duplicate those in `multi-search.cjs` and `wahlen-build.cjs`; change them together.

- Whatever the search leaves out or corrects must be stated on screen, and a reference number is never left out.
- **Subfamilies:** a product joins one only if its name, catalogue section or catalogue table says so, never by deduction (e.g. "esmagamento" does not follow from being copper or aluminium). Sections are collected from each catalogue's table of contents by `quick-page-build.cjs`.
- **`tabelas-anilhas.json`:** washer tables from Auto Geral pages 308–310, 497 and 498, transcribed by hand from the page images. One value per cell, shared cells repeated, empty when the catalogue has none; known catalogue errors are listed in `erros_do_catalogo`. The build rejects repeated references and asserts the exact list of references missing from the price list. Check new values against the image: the stored page text does not preserve rows or merged cells.

The older search interface is still built and loaded but hidden by `page.css`: its input, suggestions (`navigation.js`), result cards, compare (`compare.js`) and shortcuts (`quick-view.js`). The older steps' assertions and other features depend on it, so it was not removed. Changing it has no visible effect. `page.js` does reuse its filter `<select>`s (replacing their handlers) and opens product sheets with the global `detail()`.

### Page frame and look

`theme-build.cjs`, the last step, appends `src/tema/tema.css` and `shell.js` to `index.html`. These are real source files; edit them directly. `coverage.html` and the sheet review page (`revisao-fichas.html`) are not covered.

- **`tema.css`** applies `DESIGN.md`, including over the screens of the older steps, so its selectors have to match the specificity of the rules they replace. The search's own styles are in `src/pesquisa/page.css`. It also hides parts of the base page on purpose: the note under the banners, the footer summary, and the reader's heading, breadcrumb and hints.
- **`shell.js`** rearranges elements the earlier steps create: the top strip, the navigation (a bottom bar below 700px), the "Mais" menu, the home screen and the catalogue reader. It wraps the globals `show`, `goHome` and `openCatalogPage`, and listens for the `rq-change` event that `page.js` sends to switch between banners and results.
- **"Mais" menu:** takes every button and link of the old `main > nav` except those labelled `Produtos`, `Catálogos visuais` and `1HOURTEC`, plus the `Proposta (n)` button found by its text. Renaming any of these changes what appears.
- **Banners:** `recursos/assets/banners-catalogos/<name>.webp` (1200×500), matched to a catalogue by its displayed name in the `banners` map. `theme-build.cjs` reads that map with a regex (one `'Name': 'file',` per line, indented four spaces), asserts there are exactly 15 and that each file exists; adding a catalogue means updating the image, the map and the count. A catalogue with no button of its own (Indústria Alimentar II) opens its old cover full screen.
- **Reader:** fields are folded into "Secções e pesquisa no catálogo". Pages change by swiping the page image or with the arrow keys; both click the base page's `#catalog-prev` / `#catalog-next`, which are hidden but must stay.

### Runtime

Feature files (`quick-view`, `customer-view`, `compare`, `favorites`, `proposta`) are vanilla JS/CSS that hook into globals from the base page (`PRODUCTS`, `search()`, `cachedResults`, `detail()`, `BlinkSearch`) and DOM events such as `product-results-ready`. Most are inlined into `index.html`; `proposta`, `navigation` and `word-suggestions` ship as separate files. Product rows are arrays beginning `[reference, name, price, …]`. Favourites and recents persist in `localStorage`, the quote only for the browser session in `sessionStorage` (`blinker-*-v1` keys).

`.b64` files are build inputs: `matches.b64` is gzipped JSON linking references to catalogue pages; `customer-045169.b64` is an image.

## Known limits

- On startup the base `catalog.js` loads the whole selected visual catalogue and the price file even though the banners don't need them.
- There is no offline support, and the app loads many separate data scripts before the search is ready.
- In the reader, the phone's Back button does not return to the banners.

## Content rules

- Do not infer or invent prices, product characteristics, exact equivalences or certifications; the data is only what source documents support.
- Promotion, tariff and discount catalogues are excluded as product presentation sources, and records marked `rejected_misattribution` stay excluded.
