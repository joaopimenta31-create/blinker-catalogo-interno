require('../base/base-build.cjs');
require('../catalogos/hourtec.cjs');
require('../pesquisa/multi-search.cjs');
const fs = require('node:fs');
const path = 'public/index.html';
const html = fs.readFileSync(path,'utf8');
if (!html.includes('class="product-picker"') || !html.includes('function brandTerms(')) throw Error('Estrutura da pesquisa incompatível');
const styles = ['quick-view.css','customer-view.css'].map(f => fs.readFileSync('src/funcionalidades/'+f,'utf8')).join('\n');
const script = ['quick-view.js','customer-view.js'].map(f => fs.readFileSync('src/funcionalidades/'+f,'utf8')).join('\n');
fs.writeFileSync(path,html.replace('</html>', () => '<style>'+styles+'</style><script>'+script+'</script></html>'));

if (process.env.VERCEL_ENV !== 'production' && !(process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_GIT_COMMIT_REF === 'preview-fichas-supabase')) {
  fs.writeFileSync('public/assets/customer-045169.webp', Buffer.from(fs.readFileSync('dados/referencias/customer-045169.b64','utf8'),'base64'));
}

require('../catalogos/associate.cjs');
require('../catalogos/coverage-build.cjs');
