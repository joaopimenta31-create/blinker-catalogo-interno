const documentPageFiles = DOCUMENT_PAGE_FILES;
const documentSourceFiles = DOCUMENT_SOURCE_FILES;
const documentCatalogueTitles = DOCUMENT_CATALOG_TITLES;
const maintenanceLightingArticles = MAINTENANCE_LIGHTING_ARTICLES;
const documentPageCache = new Map();
const indexedDocumentSourceCache = new Map();

async function indexedDocumentSources(ref) {
  const file = documentSourceFiles[documentBucket(ref)];
  if (!file) return [];
  if (!indexedDocumentSourceCache.has(file)) {
    indexedDocumentSourceCache.set(file, readDocumentJson(file).catch(error => {
      indexedDocumentSourceCache.delete(file);
      throw error;
    }));
  }
  const bucket = await indexedDocumentSourceCache.get(file);
  return (Object.hasOwn(bucket, ref) ? bucket[ref] : []).map(([id, page, hasText]) => {
    const [slug, catalogTitle] = documentCatalogueTitles[id];
    return { slug, catalogTitle, page, hasText };
  });
}

async function catalogueDocumentPage(source, ref) {
  const file = documentPageFiles[source.slug]?.[source.page];
  if (!file) return;
  if (!documentPageCache.has(file)) {
    documentPageCache.set(file, readDocumentJson(file).catch(() => {
      documentPageCache.delete(file);
      return [];
    }));
  }
  return (await documentPageCache.get(file)).find(page =>
    page.page === source.page
    && page.reference_method !== 'rejected_misattribution'
    && page.references?.some(value => String(value) === ref));
}

function readableCatalogueText(text, references = [], selectedRef = '') {
  const known = new Set(references.map(String));
  const hoseHeader = /^REF\.?\s+DIÂMETRO\s+INTERIOR\s*\(mm\)\s+DIÂMETRO\s+EXTERIOR\s*\(mm\)\s+LONGITUDE\s+BOBINE\s*\(m\)\s+METRO\s+DE\s+MANGUEIRA\s*\(m\)$/iu;
  const hoseColumns = ['Ø interior (mm)', 'Ø exterior (mm)', 'Bobine (m)', 'Mangueira (m)'];
  const header = /^REF(?:ERÊNCIAS?)?\.?$/iu;
  const number = /^[+−-]?(?:\d+(?:[,.]\d+)?|[–—-])$/u;
  const lines = String(text || '').replace(/^\d+\t(?:-?\d+(?:\.\d+)?\t){9,}[^\r\n]*/gm, '')
    .split(/\r?\n/).map(line => line.trim());
  const sections = [];
  let prose = [], rows = [], columns, row;

  function paragraph() {
    if (!prose.length) return;
    sections.push('<p>' + esc(prose.join(' ')) + '</p>');
    prose = [];
  }

  function table() {
    if (row) rows.push(row);
    row = undefined;
    if (!rows.length) return;
    paragraph();
    const labelled = columns && rows.some(({ values }) => values.length === columns.length);
    const headings = labelled ? columns : ['Valores na ordem do catálogo'];
    const body = rows.map(({ ref, values }) => {
      const current = ref === selectedRef ? ' class="document-current-reference"' : '';
      const cells = labelled && values.length !== columns.length
        ? '<td colspan="' + columns.length + '">' + values.map(esc).join(' · ') + '</td>'
        : (labelled ? values : [values.join(' · ')]).map(value => '<td>' + esc(value) + '</td>').join('');
      return '<tr' + current + '><th scope="row">' + esc(ref) + '</th>' + cells + '</tr>';
    }).join('');
    sections.push('<div class="document-table-scroll document-extracted-table"><table><thead><tr>'
      + '<th scope="col">Referência</th>' + headings.map(label => '<th scope="col">' + esc(label) + '</th>').join('')
      + '</tr></thead><tbody>' + body + '</tbody></table></div>');
    rows = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.replace(/\s+/g, ' ');
    if (!line) {
      paragraph();
      continue;
    }
    if (/^REF\.?\s/iu.test(line) || header.test(line)) {
      table();
      columns = undefined;
      // The hose table has a verified header, which may occupy several extracted lines.
      const window = lines.slice(i, i + 13);
      const end = window.findIndex((_, n) => hoseHeader.test(window.slice(0, n + 1).filter(Boolean).join(' ')));
      if (end >= 0) {
        columns = hoseColumns;
        i += end;
        continue;
      }
    }
    const cells = raw.split(/\t+| {2,}/);
    const [code, ...values] = line.split(' ');
    const isHoseReference = columns === hoseColumns && /^0\d{4,8}$/.test(code);
    const separatedValues = cells[0] === code && cells.length > 1 ? cells.slice(1) : null;
    if ((known.has(code) || isHoseReference) &&
        (!values.length || values.every(value => number.test(value)) || (!columns && separatedValues))) {
      if (row) rows.push(row);
      row = { ref: code, values: !columns && separatedValues ? separatedValues : values };
      continue;
    }
    if (row && number.test(line)) {
      row.values.push(line);
      continue;
    }
    table();
    columns = undefined;
    if (line.length <= 95 && !number.test(line) && /\p{Lu}/u.test(line) &&
        !/\p{Ll}/u.test(line) && !/[.!?]$/.test(line)) {
      paragraph();
      sections.push('<h4>' + esc(line) + '</h4>');
    } else if (line.length <= 110 && /^[^:]{2,45}:\s*\S/.test(line)) {
      paragraph();
      const colon = line.indexOf(':');
      sections.push('<p><strong>' + esc(line.slice(0, colon + 1)) + '</strong>' + esc(line.slice(colon + 1)) + '</p>');
    } else {
      prose.push(line);
      if (/[.!?]$/.test(line)) paragraph();
    }
  }
  table();
  paragraph();
  return sections.join('');
}

window.BlinkerReadableCatalogueText = readableCatalogueText;

function confirmedHoseCharacteristics(ref, sources) {
  // Manutenção Geral, p. 542. The two references are in separate specification blocks.
  const source = sources.find(item => item.slug === 'manutencao-geral' && item.page === 542);
  if (!source) return '';
  const variants = {
    '02104510': {
      description: 'Mangueira tricapa para gasolina com ou sem chumbo e gasóleo.',
      rows: [
        ['Norma indicada no catálogo', 'DIN 73379'],
        ['Diâmetro interior × exterior', '4,5 × 10,5 mm'],
        ['Bobine', '15 m'],
        ['Construção', 'Interior em NBR, reforço têxtil em poliéster e exterior em CR'],
        ['Temperatura', '−30 a +110 °C'],
        ['Pressão máxima de trabalho', '10 bar'],
        ['Pressão de rotura', '20 bar'],
      ],
    },
    '021036': {
      description: 'Mangueira flexível para gasolina e gasóleo a baixa pressão.',
      rows: [
        ['Norma indicada no catálogo', 'SAE J200'],
        ['Diâmetro interior × exterior', '3 × 7 mm'],
        ['Comprimento de mangueira', '25 m'],
        ['Material', 'NBR-PVC'],
        ['Temperatura de trabalho', '−30 a +125 °C'],
        ['Pressão máxima de trabalho', '5 bar'],
        ['Pressão de rotura', '25 bar'],
      ],
    },
  };
  if (!Object.hasOwn(variants, ref)) return '';
  const { description, rows } = variants[ref];
  return '<p>' + esc(description) + '</p><dl class="document-specifications">'
    + rows.map(([name, value]) => '<div><dt>' + esc(name) + '</dt><dd>' + esc(value) + '</dd></div>').join('')
    + '</dl><p><strong>Limitação</strong> · Não apta para imersão em combustível.</p>';
}

function documentPageLabel(source) {
  return esc(source.catalogTitle) + ' · pág. ' + source.page;
}

async function documentPageText(source, ref) {
  const page = await catalogueDocumentPage(source, ref);
  return readableCatalogueText(page?.text, page?.references, ref);
}

function maintenanceLightingArticle(ref) {
  return Object.hasOwn(maintenanceLightingArticles, ref) ? maintenanceLightingArticles[ref] : undefined;
}

function maintenanceLightingEvidence(article) {
  return [
    article.title,
    article.note,
    ...article.models.flatMap(({ title, sections }) => [title, ...sections.map(row => row.join(': '))]),
  ].filter(Boolean).join('.\n');
}

function productSpecifications(rows) {
  return '<dl class="document-specifications">'
    + rows.map(([name, value]) => '<div><dt>' + esc(name) + '</dt><dd>' + esc(value) + '</dd></div>').join('')
    + '</dl>';
}

function sparcoArticle(ref) {
  const sheets = window.QUICK_DATA?.sparcoSheets;
  if (!sheets || !/^672\d{5,6}(?:-\d{2})?$/.test(ref)) return;
  if (Object.hasOwn(sheets, ref)) return { ...sheets[ref], code: ref };
  const size = Number(ref.slice(-2));
  for (const [code, sheet] of Object.entries(sheets)) {
    if (ref.slice(0, -2) !== code.slice(0, -5)) continue;
    if (size >= Number(code.slice(-5, -3)) && size <= Number(code.slice(-2))) {
      return { ...sheet, code, size };
    }
  }
}

function sparcoCharacteristics(article) {
  const rows = article.size ? [['Tamanho desta referência', String(article.size)], ...article.sections] : article.sections;
  return '<p>' + esc(article.summary) + '</p>' + productSpecifications(rows);
}

async function productExplanationEvidence(ref, preferredPage) {
  const screwCatalogue = window.BlinkerScrewCatalogue;
  const screw = preferredPage?.screw;
  if (screwCatalogue && preferredPage?.slug === screwCatalogue.slug && screw?.ref === ref) {
    return {
      text: [screw.name, ...screwCatalogue.specifications(screw)].filter(Boolean).join('\n'),
      source: 'Parafusos · pág. ' + preferredPage.page + ' e tarifa',
    };
  }

  const lighting = maintenanceLightingArticle(ref);
  if (lighting) {
    return { text: maintenanceLightingEvidence(lighting), source: 'Manutenção Geral · pág. ' + lighting.page };
  }
  const sparco = sparcoArticle(ref);
  if (sparco) {
    const size = sparco.size ? 'Tamanho desta referência: ' + sparco.size + '.' : '';
    return {
      text: [sparco.title, sparco.summary, size, ...sparco.sections.map(row => row.join(': '))].filter(Boolean).join('\n'),
      source: 'Calçado Sparco · pág. ' + sparco.page,
    };
  }
  const [record, indexed] = await Promise.all([
    productDocumentRecord(ref).catch(() => null),
    indexedDocumentSources(ref).catch(() => []),
  ]);
  if (['rejected_misattribution', 'needs_manufacturer_confirmation'].includes(record?.review?.status)) {
    return { blocked: true };
  }
  const sheet = typeof PRODUCT_TECH_SHEETS !== 'undefined' && Object.hasOwn(PRODUCT_TECH_SHEETS, ref)
    ? PRODUCT_TECH_SHEETS[ref] : null;
  if (sheet && !sheet.conflicts?.length) {
    const text = [sheet.characteristics, sheet.applications, sheet.instructions, sheet.limitations]
      .flatMap(items => (items || []).map(item => item.text)).join('\n');
    if (text) return { text, source: 'Ficha técnica do artigo' };
  }
  if (sheet?.conflicts?.length) return { blocked: true };

  const registry = record?.draft || record?.sources?.length ? await documentRegistry().catch(() => ({})) : {};
  if (record?.draft && registry[record.draft.sourceId]) {
    const text = record.draft.sections.map(section => section.text).filter(Boolean).join('\n');
    if (text.trim()) {
      const { catalogTitle, page } = registry[record.draft.sourceId];
      return { text, source: catalogTitle + ' · pág. ' + page };
    }
  }

  const sources = [...(record?.sources || []).map(id => registry[id]).filter(Boolean), ...indexed];
  if (preferredPage) {
    const title = documentCatalogueTitles.find(([slug]) => slug === preferredPage.slug)?.[1];
    if (title) sources.unshift({ ...preferredPage, catalogTitle: title });
  }
  const seen = new Set();
  for (const source of sources) {
    const key = source.slug + ':' + source.page;
    if (source.hasText === false || seen.has(key)) continue;
    seen.add(key);
    const page = await catalogueDocumentPage(source, ref);
    const text = page?.text?.replace(/^\d+\t(?:-?\d+(?:\.\d+)?\t){9,}[^\r\n]*/gm, '').trim();
    if (text) return { text, source: source.catalogTitle + ' · pág. ' + source.page };
  }
  return { text: '' };
}

async function renderProductDocument(panel, ref, hasTechnicalSheet) {
  const lighting = maintenanceLightingArticle(ref);
  if (lighting) {
    const { note, models, slug, page } = lighting;
    panel.innerHTML = '<h3>Características do produto</h3>'
      + (note ? '<p><strong>' + esc(note) + '</strong></p>' : '')
      + models.map(model => (models.length > 1 ? '<h4>' + esc(model.title) + '</h4>' : '')
        + productSpecifications(model.sections)).join('')
      + '<div class="document-links">' + documentSourceButton({ slug, catalogTitle: 'Manutenção Geral', page }) + '</div>';
    return;
  }
  const sparco = sparcoArticle(ref);
  if (sparco) {
    const catalogTitle = 'Calçado Sparco';
    const slug = 'calcado-sparco';
    panel.innerHTML = '<h3>Características do produto</h3>' + sparcoCharacteristics(sparco)
      + '<div class="document-links">'
      + documentSourceButton({ slug, catalogTitle, page: sparco.page })
      + documentSourceButton({ slug, catalogTitle: 'Guia de normas Sparco', page: 2 })
      + documentSourceButton({ slug, catalogTitle: 'Legenda de marcações Sparco', page: 3 })
      + '</div>';
    return;
  }
  const [record, registry, indexed] = await Promise.all([
    productDocumentRecord(ref).catch(() => null),
    documentRegistry().catch(() => ({})),
    indexedDocumentSources(ref),
  ]);
  if (!panel.isConnected) return;
  const candidates = [...new Set(record?.candidateSources || [])].map(id => registry[id]).filter(Boolean);
  const reviewedSources = (record?.sources || []).map(id => registry[id]).filter(Boolean);
  const sources = [...new Map([...reviewedSources, ...indexed].map(source =>
    [source.slug + ':' + source.page, source])).values()];
  const review = documentReviewHtml(record?.review, registry);
  const blocked = ['rejected_misattribution', 'needs_manufacturer_confirmation'].includes(record?.review?.status);
  let title = hasTechnicalSheet ? 'Catálogos e fontes' : 'Características do produto';
  let content = hasTechnicalSheet || blocked ? '' : confirmedHoseCharacteristics(ref, sources);
  let primary;
  if (!content && !hasTechnicalSheet && record?.draft && registry[record.draft.sourceId]
      && record.review?.status !== 'rejected_misattribution') {
    title = 'Texto do catálogo';
    content = documentDraftHtml(record.draft, registry, record.review);
  }
  if (!content && !hasTechnicalSheet && !blocked) {
    for (const source of sources) {
      if (source.hasText === false) continue;
      const text = await documentPageText(source, ref);
      if (!text) continue;
      primary = source;
      title = 'Texto do catálogo';
      content = '<p class="muted">' + documentPageLabel(source)
        + ' · A página pode incluir outros produtos.</p><div class="document-page-text">' + text + '</div>';
      break;
    }
  }
  if (!panel.isConnected) return;
  if (!content && !review && !hasTechnicalSheet) {
    content = '<p class="muted">Sem texto técnico disponível para esta referência.</p>';
  }
  if (hasTechnicalSheet && !sources.length && !candidates.length && !review) {
    panel.remove();
    return;
  }
  panel.innerHTML = '<h3>' + title + '</h3>' + review + content
    + (sources.length ? '<div class="document-links">' + sources.map(documentSourceButton).join(' ') + '</div>' : '')
    + (candidates.length ? '<details class="document-links"><summary>Possíveis páginas do catálogo</summary>'
      + candidates.map(documentSourceButton).join(' ') + '</details>' : '');

  if (blocked) return;
  for (const source of sources) {
    if (source === primary || source.hasText === false) continue;
    const details = document.createElement('details');
    details.className = 'document-links';
    details.innerHTML = '<summary>Texto do catálogo · ' + documentPageLabel(source)
      + '</summary><div class="document-page-text" aria-live="polite"></div>';
    details.addEventListener('toggle', async () => {
      if (!details.open) return;
      const body = details.lastElementChild;
      if (body.innerHTML) return;
      body.textContent = 'A carregar…';
      const text = await documentPageText(source, ref);
      body.innerHTML = text ? '<p class="muted">A página pode incluir outros produtos.</p>' + text
        : '<p class="muted">Sem texto disponível nesta página.</p>';
    });
    panel.append(details);
  }
}

const productDocumentContentStyle = document.createElement('style');
productDocumentContentStyle.textContent = `
.global-document-sheet{border:1px solid #e0e4e8!important;background:transparent!important}
.document-specifications{margin:0}
.document-specifications div{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;padding:8px 0;border-bottom:1px solid #e0e4e8}
.document-specifications dd{margin:0;font-weight:600;overflow-wrap:anywhere}
.document-page-text{line-height:1.55;overflow-wrap:anywhere}
.document-page-text p{margin:0 0 .85em}
.document-page-text h4{margin:1em 0 .4em;font-size:1em}
.document-extracted-table{margin:.75em 0 1.1em;max-width:100%}
.document-extracted-table table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.document-extracted-table th,.document-extracted-table td{padding:.45em .55em;text-align:left;border-bottom:1px solid #dfe4e8}
.document-extracted-table thead th{background:#f2f4f6;min-width:5.5ch}
.document-extracted-table tbody th{white-space:nowrap}
.document-extracted-table td{min-width:3ch}
.document-current-reference{background:#fff0df}
.document-links{margin-top:12px}
.document-links summary{cursor:pointer}
`;
document.head.append(productDocumentContentStyle);
