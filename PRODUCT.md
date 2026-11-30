# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One user: the owner of this repository. They use the catalogue on a phone or tablet, with a customer in front of them, to get a product's reference number quickly by typing a search.

## Product Purpose

An internal catalogue of Blinker products. Success is reaching the correct reference fast, from a name, size or reference number, and being able to copy it. Browsing the visual catalogues page by page is the other task the product must serve well.

The product sheet, customer presentation view, quote (proposta) and favourites exist and work, but are secondary: they were not named as priorities.

## Positioning

Search over Blinker's own price list and catalogues that narrows results step by step down to the exact reference, using only what product names, catalogue sections and catalogue tables actually say.

## Operating Context

- Phone and tablet, often one-handed and in a hurry.
- Bright light or outdoors: workshops, warehouses, a customer's premises.
- Slow or unreliable connections.
- Installable from the browser to the home screen (web app manifest). There is no offline support today.
- Static site deployed on Vercel.

## Capabilities and Constraints

- Search tolerates typos and falls back to closest matches, always saying so on screen.
- Results are narrowed through subfamily steps and filtered by family and catalogue, with sorting.
- Each result shows the reference with a copy action, the list price without VAT ("PVP sem IVA", or "Sob consulta") and, where transcribed, catalogue table values.
- Product images and catalogue pages open full screen.
- Static, framework-free web app with no dependencies. The build is a chain of in-place patches over archived base files (see `CLAUDE.md`).
- UI text is in European Portuguese.
- Terminology: referência, família, catálogo, ficha, proposta, PVP sem IVA.

## Brand Commitments

- Name: BLINKER®.
- The logo and the Blinker orange (`#ff6900`) are company identity and must be kept.
- The handwritten "João Pimenta" signature in the header is part of the identity and must be kept.
- The rest of the visual treatment is open to change.
- Chosen direction (2026-11-29): a conventional, polished retail catalogue, with Pingo Doce's online catalogue (https://www.pingodoce.pt/home/produtos/promocoes) as the craft reference: visual catalogues on entry, search on top, a navigation bar. At the bottom on phones. Secondary features live under "Mais".
- App name when installed: "Blinker Catálogo", with icons in `recursos/pwa/`.

## Evidence on Hand

- Product data, catalogue page images and documents inside `dados/arquivos/package-*.tgz`.
- Prices: `data/prices-2026-11-11.json` in the built site, labelled 11/11/2026.
- Washer table values transcribed from catalogue pages: `dados/referencias/tabelas-anilhas.json`.
- Brand reference lists: `dados/referencias/hourtec-pages.json` (1HOURTEC) and `dados/referencias/wahlen-references.json` (Wählen).
- Images in `recursos/assets/` and app icons in `recursos/pwa/`.
- Whatever these sources do not state is unknown and must not be filled in.

## Product Principles

1. The reference comes first. Anything that delays finding or copying it needs a strong reason.
2. Never infer or invent prices, characteristics, equivalences or certifications. A product joins a subfamily only if its name, section or table says so. Promotion, tariff and discount catalogues are not product presentation sources, and records marked `rejected_misattribution` stay excluded.
3. Say what the search did. Dropped words, corrections and approximate matches are stated on screen.
4. The screen may be seen by a customer, so show only what is supported by a source.
5. Keep it working in poor conditions: weight and speed on a weak connection matter.

## Accessibility & Inclusion

- Legible in bright light: strong contrast.
- Usable with one thumb: large touch targets, frequent actions within reach.
- No formal accessibility standard has been set.
