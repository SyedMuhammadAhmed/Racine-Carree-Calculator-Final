import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { frenchText, localizeFrenchAttribute } from './french-text.mjs';

// Preserve the generated markup and attributes. Only edit visible text nodes.
export function frenchDecimals() {
  return {
    name: 'french-decimals',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        const root = join(fileURLToPath(dir), 'fr');
        async function visitDirectory(directory) {
          for (const entry of await readdir(directory, { withFileTypes: true })) {
            const path = join(directory, entry.name);
            if (entry.isDirectory()) await visitDirectory(path);
            else if (entry.name.endsWith('.html')) {
              const source = await readFile(path, 'utf8');
              const document = parse(source, { sourceCodeLocationInfo: true });
              const edits = [];
              function visit(node, excluded = false) {
                const calculatorPage = /[\\/]fr[\\/](?:index\.html|(?:nth-root-calculator|racine-cubique-calculator|square-root-chart|perfect-square-calculator|perfect-cube-calculator)[\\/]index\.html)$/.test(path);
                if (calculatorPage) {
                  for (const attr of node.attrs || []) {
                    if (!['alt', 'title', 'aria-label', 'placeholder'].includes(attr.name)) continue;
                    const loc = node.sourceCodeLocation?.attrs?.[attr.name];
                    const translated = localizeFrenchAttribute(attr.value);
                    if (loc && translated !== attr.value) {
                      const escaped = translated.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
                      edits.push([loc.startOffset, loc.endOffset, `${attr.name}="${escaped}"`]);
                    }
                  }
                }
                excluded ||= ['script', 'style', 'code', 'pre', 'textarea', 'svg'].includes(node.tagName);
                const loc = node.sourceCodeLocation;
                if (!excluded && node.nodeName === '#text' && loc) {
                  const text = source.slice(loc.startOffset, loc.endOffset);
                  let translated = node.value.trim() === 'Number' ? node.value.replace('Number', 'Nombre') : node.value;
                  for (const [english, french] of frenchText) translated = translated.replaceAll(english, french);
                  const localized = translated !== node.value
                    ? translated.replace(/(\d)\.(?=\d)/g, '$1,').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
                    : text.replace(/(\d)\.(?=\d)/g, '$1,');
                  if (localized !== text) edits.push([loc.startOffset, loc.endOffset, localized]);
                }
                for (const child of node.childNodes || []) visit(child, excluded);
              }
              visit(document);
              let output = source;
              for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0])) {
                output = output.slice(0, start) + value + output.slice(end);
              }
              if (output !== source) await writeFile(path, output);
            }
          }
        }
        await visitDirectory(root);
      },
    },
  };
}
