import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { site } from './site.js';

export default defineConfig({
    plugins: [tailwindcss(), sveltekit()],
    define: {
        __API_URL__: JSON.stringify(site.api_url),
        __WEBSITE_URL__: JSON.stringify(site.website_url)
    },
    build: {
        minify: false
    }
});
