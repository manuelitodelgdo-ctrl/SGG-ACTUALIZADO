
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
    base: '/SGG-ACTUALIZADO/',

    optimizeDeps: {
        exclude: ['@sqlite.org/sqlite-wasm']
    },

    build: {
        rollupOptions: {
            input: {
                main: resolve(import.meta.dirname, 'index.html'),
                registro: resolve(import.meta.dirname, 'registro.html'),
                recuperar: resolve(import.meta.dirname, 'recuperar.html')
            }
        }
    },

    server: {
        headers: {
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp'
        }
    }
});
