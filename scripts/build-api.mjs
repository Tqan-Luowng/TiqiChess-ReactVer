import fs from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const nodeExternals = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
]);

await build({
  root: rootDir,
  configFile: false,
  publicDir: false,
  logLevel: 'info',
  ssr: {
    noExternal: true,
    target: 'node',
  },
  build: {
    ssr: path.join(rootDir, 'server/vercelHandler.ts'),
    outDir: path.join(rootDir, 'api'),
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    target: 'node20',
    rollupOptions: {
      external: (id) => nodeExternals.has(id) || id.startsWith('node:'),
      output: {
        format: 'es',
        entryFileNames: 'index.js',
        codeSplitting: false,
      },
    },
  },
});

const sfSrcDir = path.join(rootDir, 'node_modules', 'stockfish', 'bin');
const sfOutDir = path.join(rootDir, 'server', 'stockfish-lite');
fs.mkdirSync(sfOutDir, { recursive: true });

fs.copyFileSync(
  path.join(sfSrcDir, 'stockfish-19-lite-single.js'),
  path.join(sfOutDir, 'stockfish-19-lite-single.cjs'),
);
fs.copyFileSync(
  path.join(sfSrcDir, 'stockfish-19-lite-single.wasm'),
  path.join(sfOutDir, 'stockfish-19-lite-single.wasm'),
);

console.log('✓ Built api/index.js and staged server/stockfish-lite/stockfish-19-lite-single.{cjs,wasm}');
