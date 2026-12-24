import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import adapter from 'sveltekit-adapter-chrome-extension';
import { site, site_is_dev } from './site.js';

const DEV_FOLDER = 'build-dev';
const DEV_FOLDER_NEW = '.svelte-kit/build-dev';

/** The dev build has its own folder, name and icon, so that it can be installed next to the version from the store. */
function adapter_dev() {
    const extension = adapter({ pages: DEV_FOLDER_NEW });
    return {
        ...extension,
        /** @param {import('@sveltejs/kit').Builder} builder */
        async adapt(builder) {
            await extension.adapt(builder);
            cpSync('static-dev', DEV_FOLDER_NEW, { recursive: true });
            const manifest_path = `${DEV_FOLDER_NEW}/manifest.json`;
            const manifest = JSON.parse(readFileSync(manifest_path, 'utf8'));
            manifest.name = 'LinkLink Dev';
            manifest.action.default_title = 'LinkLink Dev';
            manifest.host_permissions = [`${site.api_url}/`];
            writeFileSync(manifest_path, JSON.stringify(manifest, null, 2));

            // Chrome opens no popup while its files are missing. So first the new files, then away with the old ones.
            cpSync(DEV_FOLDER_NEW, DEV_FOLDER, { recursive: true });
            for (const path of readdirSync(DEV_FOLDER, { recursive: true, encoding: 'utf8' })) {
                if (!existsSync(`${DEV_FOLDER_NEW}/${path}`))
                    rmSync(`${DEV_FOLDER}/${path}`, { recursive: true, force: true });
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
        adapter: site_is_dev ? adapter_dev() : adapter(),
        appDir: 'app',
        // Chrome starts the service worker itself, because the manifest names it.
        serviceWorker: { register: false }
    }
};
export default config;
