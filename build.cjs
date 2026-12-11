require('./passos/aspeto/previous-build.cjs');
const { execFileSync } = require('node:child_process');
execFileSync(process.execPath, ['passos/pesquisa/search-navigation-build.cjs'], {stdio:'inherit'});
require('./passos/pesquisa/wahlen-build.cjs');
require('./passos/pesquisa/word-suggestions-build.cjs');
require('./passos/aspeto/pwa-build.cjs');
require('./passos/pesquisa/quick-page-build.cjs');
require('./passos/aspeto/theme-build.cjs');
if (process.env.VERCEL_ENV === 'production' && process.env.BLINKER_PDF_SIGNER_URL && process.env.BLINKER_PDF_SIGNER_KEY) {
  execFileSync(process.execPath, ['passos/base/migrate-promotion-pdfs.cjs'], {stdio:'inherit'});
}
