// Makes the screenshots for the Chrome Web Store from the real views, with sample data. The popup uses the fake API of the
// tests. The import page is the one of the website, and its requests to the API get their answers in the browser.
import { mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { site } from '../site.js';
import type { Browser, BrowserPage } from '../tests/browser.ts';
import { find, message_is, popup_start } from '../tests/lib/save/popup.ts';

/** The size that the store wants. */
const VIEWPORT = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };
/** The same shape as the popup. Wide enough for two lists side by side, and too narrow for the names in the menu. */
const VIEWPORT_IMPORT = { width: 700, height: 750, deviceScaleFactor: 2, mobile: false };

const TAB = { url: 'https://www.kingarthurbaking.com/recipes/focaccia', title: 'Easy focaccia with rosemary' };
const TABS_OTHERS = [{ url: 'https://en.wikipedia.org/wiki/Sourdough', title: 'Sourdough' }];
const LISTS: Record<string, [url: string, name: string, description: string][]> = {
    Recipes: [
        ['https://www.seriouseats.com/pizza', 'Pizza dough that always works', 'Start one day before'],
        ['https://en.wikipedia.org/wiki/Ramen', 'Ramen', 'The four kinds of broth'],
        ['https://www.kingarthurbaking.com/recipes/bagels', 'Bagels', ''],
        ['https://www.seriouseats.com/knife-skills', 'How to cut an onion', 'With a video'],
        ['https://en.wikipedia.org/wiki/Miso', 'Miso', '']
    ],
    'Birds in our garden': [
        ['https://www.allaboutbirds.org/guide/wren', 'Wren', ''],
        ['https://en.wikipedia.org/wiki/Bird_feeder', 'Bird feeder', '']
    ],
    'Web development': [
        ['https://developer.mozilla.org/docs/Web/CSS/grid', 'CSS grid', ''],
        ['https://developer.mozilla.org/docs/Web/API', 'Web APIs', ''],
        ['https://en.wikipedia.org/wiki/HTTP', 'HTTP', '']
    ],
    'Things to build': [['https://www.instructables.com/shelf', 'A shelf without screws', '']],
    'Summer trip': [
        ['https://www.openstreetmap.org/', 'Map', ''],
        ['https://en.wikipedia.org/wiki/Lofoten', 'Lofoten', '']
    ],
    'Books to read': [['https://www.gutenberg.org/ebooks/84', 'Frankenstein', '']]
};
/** With the list that fits. */
const INBOX: [url: string, name: string, list: string][] = [
    ['https://www.seriouseats.com/dumplings', 'Dumplings for beginners', 'Recipes'],
    ['https://developer.mozilla.org/docs/Web/CSS/anchor', 'CSS anchor positioning', 'Web development'],
    ['https://www.instructables.com/birdhouse', 'A birdhouse from old wood', 'Things to build'],
    ['https://www.gutenberg.org/ebooks/345', 'Dracula', 'Books to read'],
    ['https://en.wikipedia.org/wiki/European_robin', 'European robin', 'Birds in our garden']
];

const list_open = (selector: string) => async (page: BrowserPage) => {
    await page.press(selector);
    await page.wait_for(`document.querySelectorAll('main a[target="_blank"]').length >= 5`);
};
const SCREENSHOTS: { name: string; title: string; prepare: (page: BrowserPage) => Promise<void> }[] = [
    {
        name: '1-save',
        title: 'Save any website with one click',
        async prepare(page) {
            await page.press(`document.querySelector('button[aria-label$=" inbox"]')`);
            await message_is(page, 'Suggested: Recipes');
        }
    },
    {
        name: '2-inbox',
        title: 'LinkLink suggests a list for each link',
        prepare: list_open(`document.querySelector('header a[aria-label^="Inbox"]')`)
    },
    {
        name: '3-list',
        title: 'Find your links again in lists',
        prepare: list_open(find('ul[aria-label="Lists"] > li a', 'Recipes'))
    }
];

/** The bookmarks of the browser: folders with the names and the addresses of websites. */
const BOOKMARKS: Record<string, [name: string, url: string][]> = {
    Cooking: [
        ['Pizza dough that always works', 'https://www.seriouseats.com/pizza'],
        ['Ramen', 'https://en.wikipedia.org/wiki/Ramen'],
        ['Bagels', 'https://www.kingarthurbaking.com/recipes/bagels'],
        ['How to cut an onion', 'https://www.seriouseats.com/knife-skills'],
        ['Miso', 'https://en.wikipedia.org/wiki/Miso']
    ],
    'Web development': [
        ['CSS grid', 'https://developer.mozilla.org/docs/Web/CSS/grid'],
        ['Web APIs', 'https://developer.mozilla.org/docs/Web/API'],
        ['HTTP', 'https://en.wikipedia.org/wiki/HTTP'],
        ['CSS anchor positioning', 'https://developer.mozilla.org/docs/Web/CSS/anchor']
    ],
    Garden: [
        ['Wren', 'https://www.allaboutbirds.org/guide/wren'],
        ['Bird feeder', 'https://en.wikipedia.org/wiki/Bird_feeder'],
        ['A birdhouse from old wood', 'https://www.instructables.com/birdhouse'],
        ['European robin', 'https://en.wikipedia.org/wiki/European_robin']
    ],
    Books: [
        ['Frankenstein', 'https://www.gutenberg.org/ebooks/84'],
        ['Dracula', 'https://www.gutenberg.org/ebooks/345'],
        ['Moby Dick', 'https://www.gutenberg.org/ebooks/2701'],
        ['Emma', 'https://www.gutenberg.org/ebooks/158']
    ]
};
const ACCOUNT = { name: 'Alex Hill', username: 'alex', email: 'alex@example.com' };

/** Runs in the import page: a login, the extension that gives the bookmarks, and all answers of the API. */
function import_page_fake(api_url: string, account: object, folder: object) {
    const LOGGED_IN = 3;
    localStorage.setItem('account_status', String(LOGGED_IN));
    localStorage.setItem('account_info', JSON.stringify(account));
    const sendMessage = (_id: string, _message: string, onanswer: (answer: object) => void) => onanswer(folder);
    Object.assign((window.chrome ??= {} as typeof chrome), { runtime: { sendMessage } });
    const fetch_real = window.fetch;
    window.fetch = async (input, init) => {
        const { href, pathname } = new URL(input instanceof Request ? input.url : input, location.href);
        if (!href.startsWith(api_url)) return fetch_real(input, init);
        if (pathname === '/auth/check_auth') return Response.json(account);
        if (pathname === '/import/known') return Response.json({ urls: [] });
        if (pathname === '/import/check') return Response.json(JSON.parse(String(init?.body)).urls.map(() => 'works'));
        return Response.json({ detail: 'Not Found' }, { status: 404 });
    };
}

async function import_page_open(browser: Browser) {
    const folders = Object.entries(BOOKMARKS).map(([name, links]) => ({
        ...{ name, is_root: false, folders: [] },
        links: links.map(([name, url]) => ({ name, url }))
    }));
    const values = [site.api_url, ACCOUNT, { name: '', is_root: true, links: [], folders }];
    const script_first = `if (location.origin === ${JSON.stringify(site.website_url)})
        (${import_page_fake})(...${JSON.stringify(values)});`;
    const page = await browser.page_open({ script_first, viewport: VIEWPORT_IMPORT });
    await page.goto(`${site.website_url}/import#extension=sample`);
    await page.wait_for(`document.querySelector('h1')?.innerText === 'Your new lists'`);
    await page.wait_for(`document.querySelector('main').innerText.includes('No link looks dead')`);
    // Without the frame around the focus and without the scrollbar.
    await page.evaluate(`document.activeElement.blur(); document.querySelector('main').style.scrollbarWidth = 'none'`);
    return page;
}

const frame_html = (title: string, logo: string, popup: string) => `<style>
    body { margin: 0; height: 800px; display: flex; align-items: center; gap: 72px; padding: 0 64px; box-sizing: border-box;
        background: #20252b; color: #fff; font-family: verdana, sans-serif; }
    section { flex: 1; }
    section img { width: 72px; }
    h1 { margin: 32px 0 0; font-size: 44px; line-height: 1.25; text-wrap: balance; }
    body > img { height: 690px; border-radius: 12px; box-shadow: 0 16px 48px #0008; }
</style>
<section><img src="data:image/svg+xml;base64,${logo}"><h1>${title}</h1></section>
<img src="data:image/png;base64,${popup}">`;

/** The website loads the images below the window later. */
const images_are_loaded = `document.readyState === 'complete' && [...document.images].every((image) =>
    image.complete || image.getBoundingClientRect().top > innerHeight)`;

/** Writes the screenshots into this folder and removes the ones that were in it before. */
async function screenshots_make(folder: string) {
    await rm(folder, { recursive: true, force: true });
    await mkdir(folder, { recursive: true });
    const logo = await readFile('static/favicon.svg', 'base64');
    const popup = await popup_start();
    const { api, browser } = popup;

    /** Takes the picture of the page, closes the page, and puts the picture beside the title. */
    async function screenshot_make(name: string, title: string, page: BrowserPage & { close: () => unknown }) {
        await page.pointer_move(0, 599);
        await page.wait_for(`${images_are_loaded} && document.fonts.status === 'loaded'`);
        await page.wait_for(`document.getAnimations().every(({ playState }) => playState !== 'running')`);
        const path = join(folder, `${name}.png`);
        await page.screenshot(path);
        await page.close();

        const frame = await browser.page_open({ script_first: '', viewport: VIEWPORT });
        const html = frame_html(title, logo, await readFile(path, 'base64'));
        await frame.evaluate(`document.write(${JSON.stringify(html)}); document.close()`);
        await frame.wait_for(images_are_loaded);
        await frame.screenshot(path);
        await frame.close();
    }

    try {
        for (const { name, title, prepare } of SCREENSHOTS) {
            api.scenario_set({ lists: Object.keys(LISTS), inbox: INBOX.map(([url]) => url), suggestion: 'Recipes' });
            // It gets only the host names of the sample data.
            api.icons_api_url = site.api_url;
            for (const list of api.lists)
                list.links = LISTS[list.name].map(([url, name, description], index) => ({
                    ...{ id: crypto.randomUUID(), lili_id: list.id, order_in_list: index },
                    ...{ url, name, description }
                }));
            api.inbox.links.forEach((link, index) => (link.name = INBOX[index][1]));
            for (const [url, , list] of INBOX) api.suggestions.set(url, list);

            const page = await popup.open_stored({}, TAB, TABS_OTHERS);
            await page.wait_for(`document.querySelectorAll('ul[aria-label="Lists"] > li').length > 0`);
            await prepare(page);
            await screenshot_make(name, title, page);
        }
        await screenshot_make('4-import', 'Import your browser bookmarks', await import_page_open(browser));
    } finally {
        await popup.stop();
    }
}

await screenshots_make(process.argv[2]);
