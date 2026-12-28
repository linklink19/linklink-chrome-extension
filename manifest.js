// The manifest of a build that is not the one for the Chrome Web Store. `static/manifest.json` is the base.
import { browser_name, site, site_is_dev } from './site.js';

/** @param {Record<string, any>} manifest The content of `static/manifest.json`. */
export function manifest_adapt(manifest) {
    if (site_is_dev) {
        manifest.name = 'LinkLink Dev';
        manifest.action.default_title = 'LinkLink Dev';
        manifest.host_permissions = [`${site.api_url}/`];
    }
    // Without messages from the website, the import there takes a file.
    if (browser_name !== 'chrome') delete manifest.optional_permissions;
    if (browser_name === 'firefox') {
        // Firefox has no service workers for extensions. It runs the same file as a page that it can stop.
        manifest.background = { scripts: ['service-worker.js'] };
        // Firefox does not let websites send messages to an extension.
        delete manifest.externally_connectable;
        manifest.browser_specific_settings = {
            gecko: {
                id: site_is_dev ? 'extension-dev@linklink.ink' : 'extension@linklink.ink',
                // The first version that knows `data_collection_permissions`.
                strict_min_version: '140.0',
                // The extension sends the address and the title of a page that the user saves. It has no analytics.
                data_collection_permissions: { required: ['bookmarksInfo', 'browsingActivity'] }
            }
        };
    }
    if (browser_name === 'safari') {
        // Safari compares the complete path. For the other browsers, only the host counts.
        manifest.host_permissions = [`${site.api_url}/*`];
    }
    return manifest;
}
