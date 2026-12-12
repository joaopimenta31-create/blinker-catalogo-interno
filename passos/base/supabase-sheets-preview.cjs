const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {isDeepStrictEqual} = require('node:util');

const origin = 'https://tbryvocgbkgqriouwyqe.supabase.co';
const production = process.env.VERCEL_ENV === 'production';
const endpoint = origin + '/functions/v1/' + (production ? 'blinker-product-sheets' : 'blinker-product-sheets-preview');
const customerPhoto = 'assets/customer-045169.webp';
const sprite = 'assets/product-thumbnails-v1.webp';
const key = production ? process.env.VERCEL_OIDC_TOKEN : process.env.BLINKER_SHEETS_PREVIEW_KEY;
const header = production ? 'x-vercel-oidc-token' : 'x-blinker-sheet-key';

async function request(action,file) {
  const query = new URLSearchParams({action});
  if (file) query.set('file',file);
  const response = await fetch(endpoint+'?'+query,{
    method:'POST',headers:{[header]:key},redirect:'error',signal:AbortSignal.timeout(15000),
  });
  assert(response.ok,'Dados das fichas indisponíveis: HTTP '+response.status);
  return response.json();
}

async function replaceFiles(output, files) {
  for (let first=0;first<files.length;first+=5) {
    await Promise.all(files.slice(first,first+5).map(async file=>{
      const {url} = await request('read',file);
      const target = new URL(url);
      assert(target.origin===origin && target.pathname==='/storage/v1/object/sign/product-images/catalogue-v1/'+file,
        'Caminho de ficheiro inválido');
      const response = await fetch(target,{redirect:'error',signal:AbortSignal.timeout(15000)});
      assert(response.ok,'Ficheiro de ficha indisponível: '+file);
      const data = Buffer.from(await response.arrayBuffer());
      const destination = path.join(output,file);
      const current = file===customerPhoto
        ? Buffer.from(await fs.readFile('dados/referencias/customer-045169.b64','utf8'),'base64')
        : await fs.readFile(destination);
      assert(current.equals(data),'Ficheiro da ficha divergente: '+file);
      await fs.writeFile(destination,data);
    }));
  }
}

async function build(output) {
  assert(production ? /^[\w-]+\.[\w-]+\.[\w-]+$/.test(key ?? '') : /^[a-f0-9]{64}$/.test(key ?? ''),
    'Credencial das fichas Supabase em falta');
  const specFile = path.join(output,'product-specs.js');
  const source = await fs.readFile(specFile,'utf8');
  const data = /(const PRODUCT_TECH_SHEETS=)(.*)(;\r?\n)/.exec(source);
  assert(data,'Formato das fichas técnicas inválido');
  const current = JSON.parse(data[2]);
  const {sheets,photos} = await request('sheets');
  assert(isDeepStrictEqual(sheets,current),'Ficha técnica divergente no Supabase');
  const originalPhotos = Object.fromEntries([...Object.entries(current).map(([ref,sheet])=>[ref,sheet.photo.path]),['045169',customerPhoto]]);
  assert(isDeepStrictEqual(photos,originalPhotos),'Associação de imagem divergente no Supabase');
  const docs = 'data/product-documents/';
  const filenames = (await fs.readdir(path.join(output,docs))).filter(file=>/^(?:[A-Z0-9_]{1,2}|sources)\.json$/.test(file));
  assert(filenames.includes('sources.json') && filenames.length>1,'Fontes de catálogo em falta');
  const files = [...Object.values(photos),sprite,...filenames.map(file=>docs+file)];
  await replaceFiles(output,files);
  const ordered = Object.fromEntries(Object.keys(current).map(ref=>[ref,sheets[ref]]));
  await fs.writeFile(specFile,source.replace(data[0],()=>data[1]+JSON.stringify(ordered)+data[3]));
  console.log('Fichas Supabase: '+Object.keys(sheets).length+' fichas técnicas, '+Object.keys(photos).length+
    ' fotografias, uma folha de miniaturas e '+filenames.length+' ficheiros documentais.');
}

build(process.argv[2]).catch(error=>{
  console.error(error.message);
  process.exitCode=1;
});
