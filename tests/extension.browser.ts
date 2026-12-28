// Tests the built extension with its real service worker: a popup that closes directly after a click.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import { type Browser, browser_open } from './browser.ts';
import { ApiFake, type Scenario } from './lib/save/api_fake.ts';
import { message, message_is, PAGE, row, row_press } from './lib/save/popup.ts';
import { site_dev } from '../site.js';

const LISTS = ['Shoemaking', 'Skiing', 'Recipes'];
const TABS_OTHERS = [{ url: 'https://example.com/a', title: 'A' }];
/** Longer than a popup needs to close. */
const ANSWER_LATE_MS = 300;
interface Folder {
    name: string;
    is_root: boolean;
    links: { name: string; url: string }[];
    folders: Folder[];
}

const inbox_button = `document.querySelector('button[aria-label$=" inbox"]')`;

const api = new ApiFake();
/** Stands for the website: its import page asks the extension for the bookmarks two times and sends the answers here. */
const IMPORT_PAGE = `<script type="module">
    const ask = () => new Promise((resolve) =>
        chrome.runtime.sendMessage(location.hash.replace('#extension=', ''), 'bookmarks_get', resolve));
    const answers = [await ask(), await ask()];
    await fetch('/answers', { method: 'POST', body: JSON.stringify(answers) });
</script>`;
let import_answers: unknown[] | null = null;
const website = createServer(async (request, response) => {
    if (request.url === '/answers') import_answers = JSON.parse(Buffer.concat(await request.toArray()).toString());
    response.setHeader('Content-Type', 'text/html').end(request.url === '/import' ? IMPORT_PAGE : '');
});
let browser: Browser;
let folder: string;
let extension_id: string;
let website_url: string;

before(async () => {
    const api_url = await api.start();
    website.listen(0, 'localhost');
    await once(website, 'listening');
    website_url = `http://localhost:${(website.address() as AddressInfo).port}`;
    // The build for the dev site, with the address of the fake API.
    await promisify(execFile)('pnpm', ['build:dev']);
    folder = await mkdtemp(join(tmpdir(), 'linklink-extension-build-'));
    await cp('build-dev', folder, { recursive: true });
    for (const path of await readdir(folder, { recursive: true })) {
        if (!/\.(js|json|html)$/.test(path)) continue;
        const text = await readFile(join(folder, path), 'utf8');
        await writeFile(
            join(folder, path),
            text.replaceAll(site_dev.api_url, api_url).replaceAll(site_dev.website_url, website_url)
        );
    }
    // Nobody can answer the question for the permission in a test, so the extension has it from the start.
    const manifest = JSON.parse(await readFile(join(folder, 'manifest.json'), 'utf8'));
    assert.deepEqual(manifest.optional_permissions, ['bookmarks']);
    assert.ok(!manifest.permissions.includes('bookmarks'));
    manifest.permissions.push(...manifest.optional_permissions);
    delete manifest.optional_permissions;
    await writeFile(join(folder, 'manifest.json'), JSON.stringify(manifest));
    browser = await browser_open({ has_extensions: true });
    extension_id = await browser.extension_load(folder);
});
after(async () => {
    await browser?.close();
    api.stop();
    website.close();
    website.closeAllConnections();
    if (folder) await rm(folder, { recursive: true, force: true });
});

/** The popup in a tab. Its own tab would be the active one, so the website comes from here. */
async function popup_open(scenario: Partial<Scenario> = {}) {
    api.scenario_set({ lists: LISTS, inbox: [], ...scenario });
    return popup_open_again();
}

async function popup_open_again() {
    const tabs = [{ active: true, ...PAGE }, ...TABS_OTHERS];
    const page = await browser.page_open({
        script_first: `if (window.chrome?.tabs) chrome.tabs.query = async () => ${JSON.stringify(tabs)};`
    });
    await page.goto(`chrome-extension://${extension_id}/index.html`);
    await page.wait_for(`Boolean(${row(LISTS[0])})`);
    return page;
}

for (const { name, operation, press, places } of [
    {
        name: 'a save',
        operation: 'POST /inbox/links',
        press: (page) => page.press(inbox_button),
        places: ['Inbox']
    },
    { name: 'an add', operation: 'POST /link/', press: (page) => row_press(page, 'Recipes'), places: ['Recipes'] },
    {
        name: 'a save and an add',
        operation: 'POST /inbox/links',
        press: async (page) => {
            await page.press(inbox_button);
            await row_press(page, 'Skiing');
        },
        places: ['Skiing']
    }
] as {
    name: string;
    operation: string;
    press: (page: Awaited<ReturnType<typeof popup_open>>) => Promise<void>;
    places: string[];
}[]) {
    test(`${name} finishes after the popup closed`, async () => {
        const page = await popup_open();
        const answer = api.hold(operation);
        await press(page);
        await page.close();
        assert.deepEqual(api.places(PAGE.url), []);
        await new Promise((resolve) => setTimeout(resolve, ANSWER_LATE_MS));
        answer();
        await api.places_wait(PAGE.url, places);
    });
}

test('all tabs are saved after the popup closed', async () => {
    const page = await popup_open();
    await page.press(`document.querySelector('header a[href="/tabs"]')`);
    await page.wait_for(`document.querySelector('h1').innerText === 'Save all 2 tabs'`);
    const answer = api.hold('POST /link/');
    await row_press(page, 'Recipes');
    await page.close();
    answer();
    await api.places_wait(PAGE.url, ['Recipes']);
    await api.places_wait(TABS_OTHERS[0].url, ['Recipes']);
});

// Nobody saw the error, so the next popup must tell it.
test('a save that fails after the popup closed is not lost', async () => {
    const page = await popup_open();
    api.failures.add('POST /inbox/links');
    await page.press(inbox_button);
    await page.close();
    await api.wait(() => api.operations.includes('POST /inbox/links'));
    api.failures.clear();
    const page_next = await popup_open_again();
    await page_next.wait_for(`document.body.innerText.includes('This website is not saved yet.')`);
    await page_next.press(inbox_button);
    await api.places_wait(PAGE.url, ['Inbox']);
    await page_next.close();
});

// The server moves the link when no popup is open.
test('the next popup shows the list where the server moved the link', async () => {
    const page = await popup_open({ suggestion: 'Skiing', is_automatic: true });
    await page.press(inbox_button);
    await page.wait_for(`${row('Skiing')}.innerText.includes('Added')`);
    await page.close();
    const page_next = await popup_open_again();
    await page_next.wait_for(`${row('Skiing')}.innerText.includes('Added')`);
    await page_next.close();
});

// The popup shows a save by the shortcut in the same way as its own.
for (const is_automatic of [false, true]) {
    test(`the result of the shortcut, ${is_automatic ? 'with' : 'without'} a move`, async () => {
        const page = await popup_open({ suggestion: 'Skiing', is_automatic, inbox: [PAGE.url] });
        const [link] = api.inbox.links;
        const { id, name } = api.inbox;
        const list = { id, name, is_inbox: true };
        const saved = { page: { url: PAGE.url, name: PAGE.title }, link, link_is_new: true, list, suggestion: null };
        await page.evaluate(`chrome.storage.session.set(${JSON.stringify({ background_save: saved })})`);
        await page.close();
        const page_next = await popup_open_again();
        await message_is(page_next, is_automatic ? 'Moved to Skiing' : 'Suggested: Skiing');
        await page_next.press(`${message}.querySelector('button')`);
        await api.places_wait(PAGE.url, [is_automatic ? 'Inbox' : 'Skiing']);
        await page_next.close();
    });
}

test('the import page gets the bookmarks one time after the click, and never without it', async () => {
    const page = await popup_open();
    await page.evaluate(`(async () => {
        const { id } = await chrome.bookmarks.create({ parentId: '1', title: 'Rezepte 日本' });
        await chrome.bookmarks.create({ parentId: id, title: 'Soup', url: 'https://food.example/soup' });
        await chrome.bookmarks.create({ parentId: '1', title: 'News', url: 'https://news.example/' });
    })()`);
    const extension_ask = async () => {
        const website_page = await browser.page_open({ script_first: '' });
        import_answers = null;
        await website_page.goto(`${website_url}/import#extension=${extension_id}`);
        await api.wait(() => import_answers !== null);
        await website_page.close();
        return import_answers;
    };
    assert.deepEqual(await extension_ask(), [null, null]);

    import_answers = null;
    await page.press(`document.querySelector('header a[href="/settings"]')`);
    const button = `[...document.querySelectorAll('button')].find((b) => b.innerText === 'Import bookmarks')`;
    await page.wait_for(`${button} !== undefined`);
    await page.press(button);
    await api.wait(() => import_answers !== null);
    const [folder_root, second] = import_answers as unknown as [Folder, null];
    assert.equal(second, null);
    assert.equal(folder_root.is_root, true);
    const [bar] = folder_root.folders;
    assert.equal(bar.is_root, true);
    assert.deepEqual(bar.links, [{ name: 'News', url: 'https://news.example/' }]);
    assert.deepEqual(bar.folders, [
        {
            name: 'Rezepte 日本',
            is_root: false,
            links: [{ name: 'Soup', url: 'https://food.example/soup' }],
            folders: []
        }
    ]);
    await page.close();
});
