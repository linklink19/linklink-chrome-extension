import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { browser_name, site } from './site.js';

export default defineConfig({
    plugins: [tailwindcss(), sveltekit()],
    define: {
        __BROWSER_NAME__: JSON.stringify(browser_name),
        __API_URL__: JSON.stringify(site.api_url),
        __WEBSITE_URL__: JSON.stringify(site.website_url)
    },
    build: {
        minify: false
    }
});
