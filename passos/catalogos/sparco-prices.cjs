const assert = require('node:assert/strict');

module.exports = function sparcoPrices(layout, catalogue, tariff) {
  assert.equal(catalogue.pdf_sha256, layout.pdfSha256, 'Rever a posição dos códigos na nova edição Sparco');
  const prices = new Map(tariff.rows.map(([ref, , price]) => [ref, price]));
  const pages = {};
  for (const [page, models] of Object.entries(layout.pages)) {
    assert(Number(page) <= catalogue.page_count, 'Página Sparco em falta');
    pages[page] = models.map(([code, right, center]) => {
      const [, prefix, first, last] = code.match(/^(672\d{3,4})(\d{2})-(\d{2})$/);
      const groups = [];
      for (let size = Number(first); size <= Number(last); size++) {
        const price = prices.get(prefix + size) || '';
        const previous = groups.at(-1);
        if (previous?.price === price) previous.last = size;
        else groups.push({ first: size, last: size, price });
      }
      const lines = groups.map(group => {
        const price = group.price ? group.price + ' €' : 'Sob consulta';
        if (groups.length === 1) return price;
        const sizes = group.first === group.last ? group.first : group.first + '–' + group.last;
        return sizes + ' · ' + price;
      });
      return [code, right, center, lines];
    });
  }
  return { width: layout.width, height: layout.height, pages };
};
