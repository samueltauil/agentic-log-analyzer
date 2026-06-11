#!/usr/bin/env node
// Extracts the embedded analyzer data (chartData / entrypoints / defaultSizes)
// from @next/bundle-analyzer HTML reports and writes a compact JSON sibling
// (<name>-stats.json) plus a flat <name>-modules.json suitable for `jq`.
//
// Why: blob-storage egress is firewalled in some agent sandboxes, but the HTML
// itself ships in the artifact. The HTML is huge and not LLM-friendly; the
// embedded JSON tree is small and trivial to query.

import { promises as fs } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ANALYZE_DIR = process.argv[2] || path.join(process.cwd(), '.next', 'analyze');

function readJsLiteral(source, varName) {
  const marker = `window.${varName} = `;
  const start = source.indexOf(marker);
  if (start === -1) return undefined;
  let i = start + marker.length;
  const first = source[i];
  if (first === '"' || first === "'") {
    const quote = first;
    i++;
    let out = '';
    while (i < source.length) {
      const ch = source[i];
      if (ch === '\\') { out += ch + source[i + 1]; i += 2; continue; }
      if (ch === quote) break;
      out += ch;
      i++;
    }
    return JSON.parse(`"${out}"`);
  }
  if (first !== '[' && first !== '{') {
    const end = source.indexOf(';', i);
    return JSON.parse(source.slice(i, end));
  }
  const open = first;
  const close = open === '[' ? ']' : '}';
  let depth = 0;
  let inString = false;
  let strQuote = '';
  let j = i;
  while (j < source.length) {
    const ch = source[j];
    if (inString) {
      if (ch === '\\') { j += 2; continue; }
      if (ch === strQuote) inString = false;
    } else {
      if (ch === '"' || ch === "'") { inString = true; strQuote = ch; }
      else if (ch === open) depth++;
      else if (ch === close) { depth--; if (depth === 0) { j++; break; } }
    }
    j++;
  }
  return JSON.parse(source.slice(i, j));
}

function flatten(groups, parentPath = '') {
  const rows = [];
  for (const g of groups || []) {
    const here = parentPath ? `${parentPath}/${g.label}` : g.label;
    const hasChildren = Array.isArray(g.groups) && g.groups.length > 0;
    if (!hasChildren) {
      rows.push({
        path: here,
        statSize: g.statSize ?? null,
        parsedSize: g.parsedSize ?? null,
        gzipSize: g.gzipSize ?? null,
      });
    } else {
      rows.push(...flatten(g.groups, here));
    }
  }
  return rows;
}

function summarize(chunks) {
  const modules = [];
  for (const chunk of chunks) {
    for (const m of flatten([chunk])) {
      modules.push({
        chunk: chunk.label,
        chunkParsedSize: chunk.parsedSize ?? null,
        ...m,
      });
    }
  }
  modules.sort((a, b) => (b.parsedSize ?? 0) - (a.parsedSize ?? 0));
  return modules;
}

async function processHtml(filePath) {
  const html = await fs.readFile(filePath, 'utf8');
  const chartData = readJsLiteral(html, 'chartData');
  if (!chartData) {
    console.warn(`[extract-bundle-stats] no chartData found in ${filePath}, skipping`);
    return null;
  }
  const entrypoints = readJsLiteral(html, 'entrypoints') ?? [];
  const defaultSizes = readJsLiteral(html, 'defaultSizes') ?? 'parsed';

  const base = filePath.replace(/\.html$/, '');
  const statsPath = `${base}-stats.json`;
  const modulesPath = `${base}-modules.json`;

  const chunkSummary = chartData.map((c) => ({
    label: c.label,
    statSize: c.statSize ?? null,
    parsedSize: c.parsedSize ?? null,
    gzipSize: c.gzipSize ?? null,
  }));
  const totals = chunkSummary.reduce(
    (acc, c) => ({
      statSize: acc.statSize + (c.statSize || 0),
      parsedSize: acc.parsedSize + (c.parsedSize || 0),
      gzipSize: acc.gzipSize + (c.gzipSize || 0),
    }),
    { statSize: 0, parsedSize: 0, gzipSize: 0 },
  );

  const compactStats = { defaultSizes, totals, entrypoints, chunks: chunkSummary };
  const modules = summarize(chartData);

  await fs.writeFile(statsPath, JSON.stringify(compactStats, null, 2));
  await fs.writeFile(modulesPath, JSON.stringify(modules, null, 2));

  return { statsPath, modulesPath, chunks: chunkSummary.length, modules: modules.length };
}

async function main() {
  let entries;
  try {
    entries = await fs.readdir(ANALYZE_DIR);
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.warn(`[extract-bundle-stats] ${ANALYZE_DIR} does not exist, nothing to do`);
      return;
    }
    throw err;
  }
  const htmls = entries.filter((f) => f.endsWith('.html')).map((f) => path.join(ANALYZE_DIR, f));
  if (htmls.length === 0) {
    console.warn(`[extract-bundle-stats] no .html files under ${ANALYZE_DIR}`);
    return;
  }
  for (const file of htmls) {
    const result = await processHtml(file);
    if (result) {
      console.log(
        `[extract-bundle-stats] ${path.basename(file)} -> ${path.basename(result.statsPath)} (${result.chunks} chunks, ${result.modules} modules)`,
      );
    }
  }
}

main().catch((err) => {
  console.error('[extract-bundle-stats] failed:', err);
  process.exit(1);
});
