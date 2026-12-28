// Tests where the icon of a site comes from.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { popup_start } from '../save/popup.ts';

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

// The API has an old logo for the own website, but a site with a similar name keeps its icon.
for (const { url, path } of [
    { url: 'https://linklink.ink/', path: '/favicon.svg' },
    { url: 'https://dev.linklink.ink/lili/1', path: '/favicon.svg' },
    { url: 'https://notlinklink.ink/', path: '/favicon/notlinklink.ink.png' }
]) {
    test(`the icon of ${url}`, async () => {
        popup.api.scenario_set({ lists: [], inbox: [] });
        const page = await popup.open_stored({}, { url, title: 'Site' });
        // The fake API has no icons, so the popup replaces the failed one. Its request still shows the address.
        await page.wait_for(`document.querySelector('main img')?.complete`);
        const requests = popup.api.operations.filter((operation) => operation.startsWith('GET /favicon/'));
        assert.deepEqual(requests, path === '/favicon.svg' ? [] : [`GET ${path}`]);
        await page.wait_for(`document.querySelector('main img').getAttribute('src') === '/favicon.svg'`);
        assert.deepEqual(page.errors, []);
        await page.close();
    });
}
