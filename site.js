// The addresses and the browser of a build. `pnpm build` is for the store, `pnpm build:dev` is for tests on the dev site.
import process from 'node:process';

const SITES = {
    production: { api_url: 'https://api.linklink.ink', website_url: 'https://linklink.ink' },
    dev: { api_url: 'https://dev-api.linklink.ink', website_url: 'https://dev.linklink.ink' }
};

const name = process.env.LINKLINK_SITE ?? 'production';
if (name !== 'production' && name !== 'dev') {
    throw new Error(`LINKLINK_SITE is "${name}". Use "production" or "dev".`);
}

export const site_is_dev = name === 'dev';
export const site = SITES[name];
export const site_dev = SITES.dev;

/** `chrome` is for all browsers with the engine of Chrome: Edge, Brave, Opera, Vivaldi, Arc. */
const BROWSERS = ['chrome', 'firefox', 'safari'];
export const browser_name = process.env.LINKLINK_BROWSER ?? 'chrome';
if (!BROWSERS.includes(browser_name)) {
    throw new Error(`LINKLINK_BROWSER is "${browser_name}". Use one of: ${BROWSERS.join(', ')}.`);
}
