// Optional offline distribution. The hosted game uses native ES modules as before.
// Run from the repository root with "bun tools/standalone.mjs".
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const read = path => readFileSync(path, 'utf8');
const main = read('src/main.js');
const page = read('index.html');
const modules = [...main.matchAll(/soft\('([^']+)'\)/g)].map(m => m[1]);
if (!modules.length || !main.includes('await import(path)')) throw Error('Unexpected module loader');

// Bun can bundle literal import paths. Keep each module's own error boundary.
const imports = modules.map(p => JSON.stringify(p) + ':()=>import(' + JSON.stringify(p) + ')');
const source = main.replace('await import(path)', 'await ({' + imports.join(',') + '})[path]()');
const result = await Bun.build({
  entrypoints: ['./src/main.js'], target: 'browser', minify: true, splitting: false,
  plugins: [{
    name: 'inline-simbucks',
    setup(build) {
      build.onLoad({filter: /\/src\/main\.js$/}, () => ({ contents: source, loader: 'js' }));
      build.onResolve({filter: /^three(\/|$)/}, ({path}) => ({
        path: resolve(path === 'three' ? 'vendor/three.module.js' : path.replace('three/', 'vendor/')),
      }));
    },
  }],
});
if (!result.success) throw result.logs;
if (result.outputs.length !== 1) throw Error('Expected one JS bundle');
const code = await result.outputs[0].text();
if (/\bimport\s*\(|\bimport\.meta\b|^import\s/m.test(code)) throw Error('Unresolved external import');

const licence = `SIM✱BUCKS, modified for barista service. Apache License 2.0
${read('LICENSE')}

Three.js (MIT)
Copyright 2010-2025 Three.js Authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const begin = page.indexOf('<script type="importmap">');
const boot = page.indexOf('<script type="module">');
const entry = "import('./src/main.js')";
if (begin < 0 || boot < begin || !page.includes(entry)) throw Error('Unexpected boot page');
const html = page.slice(0,begin)
  .replace('</head>', () => '<style id="sb-hud-css">' + read('src/ui/hud.css') + '</style></head>')
  + '<!--\n' + licence.replaceAll('--','–') + '\n-->\n'
  + page.slice(boot).replace(entry, () => '(async()=>{\n' + code.replace(/<\/script/ig,'<\\/script') + '\n})()');
mkdirSync('scratch', {recursive:true});
writeFileSync('scratch/Simbucks.html',html);
console.log('Saved scratch/Simbucks.html (' + modules.length + ' modules and vendored Three.js)');
