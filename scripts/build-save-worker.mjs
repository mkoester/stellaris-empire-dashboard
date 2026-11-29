#!/usr/bin/env node
import { build } from 'vite';

await build({
	configFile: false,
	logLevel: 'warn',
	build: {
		ssr: 'src/lib/server/save-worker.ts',
		outDir: 'build/server/chunks',
		emptyOutDir: false,
		rollupOptions: {
			external: ['jomini'],
			output: { entryFileNames: 'save-worker.mjs', chunkFileNames: '[name]-[hash].mjs' }
		}
	}
});
