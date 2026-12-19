import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// After each build, writes sw.js with the list of every finished file.
// The version changes whenever any file changes, so phones pick up updates.
function offlineHelper() {
  let outDir;
  return {
    name: 'offline-helper',
    apply: 'build',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name))
        .sort();
      const template = readFileSync('src/sw-template.js', 'utf8');
      const hash = createHash('sha256').update(template);
      for (const f of files) hash.update(f.slice(outDir.length)).update(readFileSync(f));
      const urls = files.map((f) => f.slice(outDir.length + 1).replaceAll('\\', '/'))
        .map((f) => (f === 'index.html' ? './' : f));
      writeFileSync(join(outDir, 'sw.js'), template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(urls)));
    },
  };
}

export default defineConfig({ base: './', plugins: [tailwindcss(), offlineHelper()] });
