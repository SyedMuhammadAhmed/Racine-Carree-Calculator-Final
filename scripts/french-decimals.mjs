import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { frenchText } from './french-text.mjs';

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
                excluded ||= ['script', 'style', 'code', 'pre', 'textarea', 'svg'].includes(node.tagName);
                const loc = node.sourceCodeLocation;
                if (!excluded && node.nodeName === '#text' && loc) {
                  const text = source.slice(loc.startOffset, loc.endOffset);
                  let translated = node.value;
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
