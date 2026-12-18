import { defineConfig } from 'vite';

export default defineConfig({
    base: '/SGG/',

    optimizeDeps: {
        exclude: ['@sqlite.org/sqlite-wasm']
    },

    server: {
        headers: {
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp'
        }
    }
});