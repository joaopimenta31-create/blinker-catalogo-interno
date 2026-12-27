const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname,'../..');
const output = path.join(root,'public');
const index = path.join(output,'index.html');
let html = fs.readFileSync(index,'utf8');
for (const [source,dest] of [['src/offline/client.js','offline-client.js'],['src/pesquisa/photo-search.js','photo-search.js']]) {
  const content = fs.readFileSync(path.join(root,source));
  fs.writeFileSync(path.join(output,dest),content);
  const hash = crypto.createHash('sha256').update(content).digest('hex').slice(0,12);
  html = html.replace('</html>', '<script defer src="/'+dest+'?v='+hash+'"></script>\n</html>');
}
fs.writeFileSync(index,html);
const core = new Set(['/']);
for (const match of html.matchAll(/\b(?:src|href)="([^"]+)"/g)) {
  const url = match[1];
  if (!/^(?:https?:|data:|#|\/\/)/i.test(url) && /\.(?:js|css|webp|png|jpe?g|woff2?|ttf|webmanifest)(?:\?.*)?$/i.test(url)
    && fs.existsSync(path.join(output,url.split('?')[0]))) core.add('/'+url.replace(/^\//,''));
}
for (const file of ['data/prices-2026-11-11.json','assets/signature.ttf']) if (fs.existsSync(path.join(output,file))) core.add('/'+file);
const worker = 'const CORE = '+JSON.stringify([...core])+';\n'+fs.readFileSync(path.join(root,'src/offline/worker.js'),'utf8');
fs.writeFileSync(path.join(output,'blinker-offline-worker.js'),worker);
console.log('Modo offline: '+core.size+' recursos essenciais.');
