const documentPageFiles = DOCUMENT_PAGE_FILES;
const documentSourceFiles = DOCUMENT_SOURCE_FILES;
const documentCatalogueTitles = DOCUMENT_CATALOG_TITLES;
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

function readableCatalogueText(text) {
  return String(text || '').replace(/^\d+\t[^\r\n]*/gm, '').trim()
    .split(/\r?\n\s*\r?\n/).flatMap(block => {
      const lines = block.split(/\r?\n/).map(line => line.trim().replace(/ {2,}/g, ' ')).filter(Boolean);
      return lines.length ? ['<p>' + lines.map(esc).join('<br>') + '</p>'] : [];
    }).join('');
}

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
  return readableCatalogueText((await catalogueDocumentPage(source, ref))?.text);
}

async function renderProductDocument(panel, ref, hasTechnicalSheet) {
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
.document-links{margin-top:12px}
.document-links summary{cursor:pointer}
`;
document.head.append(productDocumentContentStyle);
