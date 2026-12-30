import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import adapter from 'sveltekit-adapter-chrome-extension';
import { manifest_adapt } from './manifest.js';
import { browser_name, site_is_dev } from './site.js';

const manifest_version = JSON.parse(readFileSync('static/manifest.json', 'utf8')).version;
const is_chrome_store = browser_name === 'chrome' && !site_is_dev;
const FOLDER = ['build', browser_name !== 'chrome' && browser_name, site_is_dev && 'dev'].filter(Boolean).join('-');
const FOLDER_NEW = `.svelte-kit/${FOLDER}`;

/** For all builds with their own manifest. The dev builds also have their own icon. */
function adapter_own_manifest() {
    const extension = adapter({ pages: FOLDER_NEW });
    return {
        ...extension,
        /** @param {import('@sveltejs/kit').Builder} builder */
        async adapt(builder) {
            await extension.adapt(builder);
            if (site_is_dev) cpSync('static-dev', FOLDER_NEW, { recursive: true });
            const manifest_path = `${FOLDER_NEW}/manifest.json`;
            const manifest = manifest_adapt(JSON.parse(readFileSync(manifest_path, 'utf8')));
            writeFileSync(manifest_path, JSON.stringify(manifest, null, 2));

            // Chrome opens no popup while its files are missing. So first the new files, then away with the old ones.
            cpSync(FOLDER_NEW, FOLDER, { recursive: true });
            for (const path of readdirSync(FOLDER, { recursive: true, encoding: 'utf8' })) {
                if (!existsSync(`${FOLDER_NEW}/${path}`)) rmSync(`${FOLDER}/${path}`, { recursive: true, force: true });
            }
        }
    };
}

/** @type {import('@sveltejs/kit').Config} */
const config = {
    extensions: ['.svelte'],
    // Consult https://kit.svelte.dev/docs/integrations#preprocessors
    // for more information about preprocessors
    preprocess: [vitePreprocess()],

    kit: {
        // adapter-auto only supports some environments, see https://kit.svelte.dev/docs/adapter-auto for a list.
        // If your environment is not supported or you settled on a specific environment, switch out the adapter.
        // See https://kit.svelte.dev/docs/adapters for more information about adapters.
        adapter: is_chrome_store ? adapter() : adapter_own_manifest(),
        appDir: 'app',
        typescript: {
            config: (config) => ({ ...config, include: [...config.include, '../store/**/*.ts'] })
        },
        // Mozilla builds the source again and compares the files, so the name must not be the time of the build.
        ...(browser_name === 'firefox' && { version: { name: manifest_version } }),
        // Chrome starts the service worker itself, because the manifest names it.
        serviceWorker: { register: false }
    }
};
export default config;
