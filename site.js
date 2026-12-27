// The addresses that a build uses. `pnpm build` is for the store, `pnpm build:dev` is for tests on the dev site.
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
