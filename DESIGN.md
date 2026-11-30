---
name: Blinker Catálogo
description: Retail-style catalogue with banners on entry and search always on top.
colors:
  blinker-orange: "#ff6900"
  burnt-orange: "#813400"
  orange-tint: "#fff0e5"
  orange-wash: "#fff4ee"
  selection: "#ffd2b3"
  signature-cream: "#fff2e8"
  ink: "#17212b"
  slate: "#515d67"
  edge: "#7d8791"
  button-line: "#c5ccd3"
  line: "#e3e6ea"
  soft: "#f3f5f7"
  white: "#ffffff"
typography:
  wordmark:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  headline-phone:
    fontSize: "24px"
    fontWeight: 700
  title:
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  input:
    fontSize: "16px"
    fontWeight: 400
  secondary:
    fontSize: "14px"
  label:
    fontSize: "13px"
  caption:
    fontSize: "12px"
  reference:
    fontFamily: "ui-monospace, Consolas, monospace"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
  signature:
    fontFamily: "BlinkerSignature, 'Segoe Script', 'Snell Roundhand', cursive"
    fontSize: "24px"
    fontWeight: 500
rounded:
  control: "10px"
  tile: "12px"
  card: "14px"
  dialog: "16px"
  sheet: "20px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  xxl: "28px"
components:
  search-pill:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    typography: "{typography.input}"
    rounded: "{rounded.pill}"
    height: "52px"
  search-submit:
    backgroundColor: "{colors.blinker-orange}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    size: "44px"
  button:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "44px"
  button-primary:
    backgroundColor: "{colors.blinker-orange}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
  chip:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 16px"
  chip-open:
    backgroundColor: "{colors.orange-tint}"
    textColor: "{colors.burnt-orange}"
  nav-item:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "48px"
  nav-item-current:
    backgroundColor: "{colors.orange-tint}"
    textColor: "{colors.burnt-orange}"
  catalogue-banner:
    backgroundColor: "{colors.soft}"
    rounded: "{rounded.card}"
  reader-fields:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "0 14px"
  product-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "12px"
  notice:
    backgroundColor: "{colors.orange-wash}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    padding: "12px 14px"
---

# Design System: Blinker Catálogo

## Overview

**Creative North Star: "The Shop Window" (A montra)**

A conventional, polished retail catalogue. Opening the app shows one banner per catalogue; the search is always on top; everything else waits under "Mais". Pingo Doce's online catalogue is the craft reference the owner chose; its brand is not copied.

The page is white and open, so the banners and product pages supply the colour. Orange marks the search action, the current place and the main action. A thin ink strip at the very top carries the signature. The screen is still read in bright light, with one hand, in front of a customer.

The frame lives in `src/tema/` (`tema.css`, `shell.js`) and the search in `src/pesquisa/`. Older screens are restyled from `tema.css`. The separate coverage and sheet review pages are not covered.

**Key Characteristics:**
- One banner per catalogue on entry, large enough to read.
- A pill-shaped search with a round orange button, sticky while scrolling.
- Navigation at the bottom on phones and in the header from 700px.
- White surfaces with thin borders; system fonts; drawn line icons.
- The reference number is the largest text in a product result.

## Colors

White and cool greys with one orange.

### Primary
- **Blinker Orange** (`blinker-orange`): wordmark, search button, "Copiar", primary buttons, selected chips.

### Secondary
- **Burnt Orange** (`burnt-orange`): orange text on light backgrounds, current navigation item, text caret, focus outline.
- **Orange Tint** (`orange-tint`) and **Orange Wash** (`orange-wash`): current and hover fills; notices.
- **Selection** (`selection`): selected text.

### Neutral
- **Ink** (`ink`): text and the top strip. **Signature Cream** (`signature-cream`) is the signature on it.
- **Slate** (`slate`): secondary text.
- **Edge** (`edge`): borders of fields, selects and the search pill, visible in bright light.
- **Button Line** (`button-line`): borders of buttons that carry their own text.
- **Line** (`line`): card borders and dividers.
- **Soft** (`soft`): image placeholders, thumbnail backgrounds, hover fills.
- **White** (`white`): the page.

### Named Rules
**The Ink On Orange Rule.** Text and icons on Blinker Orange are Ink (5.6:1). White on it reaches only 2.9:1.

**The Orange Is Not Text Rule.** On light backgrounds, orange text is Burnt Orange. The wordmark is the one exception.

**The Field Edge Rule.** Anything typed into or chosen from uses an Edge border, never Line.

## Typography

**Body Font:** the system UI font
**Reference Font:** the system monospace
**Signature Font:** BlinkerSignature (`recursos/assets/signature.ttf`, licence beside it)

**Character:** Native and quick. Weight and size make the hierarchy.

### Hierarchy
- **Wordmark**: BLINKER®, 28px on phones.
- **Headline**: page title ("Catálogos"); `headline-phone` below 700px.
- **Title**: catalogue and product names.
- **Reference**: reference number in a result.
- **Body**, **Input** (16px avoids zoom on focus), **Secondary** (counts), **Label** (price, table line), **Caption** (top strip, bottom bar).
- **Signature**: the top strip only.

### Named Rules
**The Reference First Rule.** Nothing in a product result is larger or heavier than the reference.

**The Signature Stays Put Rule.** The signature face appears once, in the top strip.

## Layout

Content is centred at 1200px at most with 16px side padding; the header bands align to the same edges. Order: ink strip, header, sticky search, content. The base page's note under the banners and its footer summary are not shown.

- **Catalogue banners:** 1 column on phones, 2 from 700px, 3 from 1100px; banners keep their 12:5 shape and are never cropped.
- **Product results:** one column of rows on phones, two from 700px, four vertical cards from 960px.
- **Navigation:** below 700px a fixed bottom bar with three items (Catálogos, Pesquisar, Mais); from 700px, two items at the right of the header.
- **Reader:** replaces the banners. From the top, under the sticky search: the folded fields, "Todos os catálogos" (back to the banners), the page title, the page image, its reference table, the page thumbnails and the buttons that change thumbnail set. Opening a page scrolls it clear of the search.
- **Search on narrow phones:** below 480px, "Filtros" shows as an icon and keeps its name for screen readers.

## Elevation & Depth

Flat. Separation comes from borders and soft fills. The one shadow belongs to the "Mais" panel when it floats over the page from 700px (`0 12px 32px`, translucent ink). Dialogs sit on a translucent ink backdrop.

### Named Rules
**The Floating Only Rule.** A shadow means the surface floats over the page. Nothing resting on the page has one.

## Shapes

Round where you act, gently rounded where you read. Search, chips, navigation items, primary buttons and "Todos os catálogos" are pills; fields and plain buttons use `control`; cards, banners and the folded reader fields `card`; dialogs `dialog`; bottom sheets `sheet` on the top corners.

## Components

### Search
A 52px pill with an Edge border, holding input, clear and a round orange submit button; "Filtros" beside it. Focus turns the pill orange with an orange outline. Step chips scroll in one row below.

### Navigation
Icon plus label. Current item: Orange Tint with Burnt Orange. The bottom bar stacks icon over label at 56px high.

### "Mais" menu
A dialog listing the secondary functions as full-width 54px rows: bottom sheet on phones, floating panel from 700px.

### Catalogue banner
The owner's artwork from `recursos/assets/banners-catalogos/` (1200×500 WebP, named after the catalogue), with no caption: the banner carries the title, and the name is kept for screen readers and shown if the image fails. Hover draws an orange outline. A catalogue with only its cover (no PDF yet) shows its note in Slate under the banner and opens the cover full screen. A new catalogue needs a banner and an entry in `shell.js`.

### Catalogue reader
The page and its table, with little around them. The base page's heading, breadcrumb, price heading, hints, result count and page and thumbnail counters are not shown (the counts stay available to screen readers).

- **Folded fields:** one disclosure, "Secções e pesquisa no catálogo", closed at first, with a Line border and `card` corners. It holds the catalogue choice, the search inside the catalogue, its brand, section and tab filters, and the link to the original source.
- **Turning pages:** swipe left on the page image for the next page and right for the previous one; with the image focused, the arrow keys do the same. There are no visible previous and next buttons. Swiping is off while the screen is pinch-zoomed, and vertical scrolling and pinch zoom keep working over the image. The instruction is read to screen readers only.
- **Thumbnails:** the selected page has an orange border.
- **Page table:** header row on Orange Tint.

### Product result
White card with a Line border: thumbnail, name, reference with an orange "Copiar" pill, price, and the catalogue table line.

### Buttons and fields
Plain buttons: white, Button Line border, 44px minimum. Primary: orange pill with Ink text. Fields and selects: 48px, Edge border. Focus: 2px Burnt Orange outline.

### Icons
Authored SVG, 24px, 1.8px rounded stroke, current colour.

## Do's and Don'ts

### Do:
- **Do** open on the catalogue banners and keep the search reachable on every screen.
- **Do** keep the BLINKER® wordmark, Blinker Orange and the signature.
- **Do** keep touch targets at least 44px and text contrast at 4.5:1 or better.
- **Do** put new secondary functions under "Mais".
- **Do** write interface text in European Portuguese.
- **Do** put new reader fields inside "Secções e pesquisa no catálogo".

### Don't:
- **Don't** add loose rows of buttons for navigation.
- **Don't** crop the catalogue banners or substitute other images for them.
- **Don't** put white or small light text on Blinker Orange.
- **Don't** add new shades of orange.
- **Don't** restyle older screens by editing the archived base page.
- **Don't** bring back explanatory notes, breadcrumbs or counters around the banners and the reader.
