require('./passos/aspeto/previous-build.cjs');
const { execFileSync } = require('node:child_process');
execFileSync(process.execPath, ['passos/pesquisa/search-navigation-build.cjs'], {stdio:'inherit'});
require('./passos/pesquisa/wahlen-build.cjs');
require('./passos/pesquisa/word-suggestions-build.cjs');
require('./passos/aspeto/pwa-build.cjs');
require('./passos/pesquisa/quick-page-build.cjs');
require('./passos/aspeto/theme-build.cjs');
require('./passos/funcionalidades/equivalences-build.cjs');
require('./passos/aspeto/offline-build.cjs');

require('./passos/catalogos/audit-build.cjs');
require('./passos/funcionalidades/gio-build.cjs');
