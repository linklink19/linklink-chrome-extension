// The popup in a normal page: a local website, a fake API and a small copy of the `chrome` functions that it uses.
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { browser_open, type BrowserPage } from '../../browser.ts';
import { ApiFake, type Scenario } from './api_fake.ts';

export const PAGE = { url: 'https://spoons.example/', title: 'Spoon workshop' };

const CHROME_FAKE = `{
    let worker;
    const area = () => {
        const values = {};
        return {
            get: async (key) => (key in values ? { [key]: values[key] } : {}),
            set: async (changes) => void Object.assign(values, changes),
            remove: async (key) => void delete values[key]
        };
    };
    Object.assign((window.chrome ??= {}), {
        runtime: {
            // The service worker runs in the page. It gets and gives only data, as in Chrome.
            sendMessage: async (task) => {
                // One time, so that no task goes before an earlier one.
                worker ??= import('/src/lib/background/task_run.ts');
                const { task_run } = await worker;
                return JSON.parse(JSON.stringify(await task_run(JSON.parse(JSON.stringify(task)))));
            }
        },
        commands: { getAll: async () => [{ name: 'save_page', shortcut: '⌥⇧S' }] },
        tabs: {
            query: async () => [
                { active: true, ...(window.tab_active ?? ${JSON.stringify(PAGE)}) },
                ...(window.tabs_others ?? [])
            ],
            create: async ({ url }) => void (window.url_created = url)
        },
        action: { setBadgeText: async () => {} },
        storage: { local: area(), session: area() }
    });
}`;

/** JavaScript that gives an element of the popup. */
export const find = (selector: string, text: string) =>
    `[...document.querySelectorAll('${selector}')].find((element) => element.innerText.includes('${text}'))`;
export const row = (name: string) => find('ul[aria-label="Lists"] > li', name);
export const undo = find('button', 'Undo');
export const message = `document.querySelector('[aria-label="Last action"]')`;
/** The part of a row that opens the list. */
export const row_open = (name: string) => `${row(name)}.querySelector('a')`;
/** The button of a row, which shows only under the pointer. Before its first hover, the name is under the pointer. */
const row_button = (name: string) => `${row(name)}.querySelector('button.btn-row')`;
export async function row_press(page: BrowserPage, name: string, click_count = 1) {
    await rows_rest(page);
    await page.press(row_button(name), click_count);
}
export const message_is = (page: BrowserPage, text: string) =>
    page.wait_for(`${message}?.innerText.includes('${text}')`);
export const message_is_gone = (page: BrowserPage) => page.wait_for(`!${message}`);
export const menu_button = (name: string) => `document.querySelector('button[aria-label="Actions for ${name}"]')`;
/** An item can have a hint in its second line. */
export const menu_item = (label: string) =>
    `[...document.querySelectorAll('[role=menuitem]')].find(({ innerText }) => innerText.trim().split('\\n')[0] === '${label}')`;
export const rows_rest = (page: BrowserPage) =>
    page.wait_for(`!document.getAnimations().some(({ effect }) => effect.target.matches('li'))`);

export async function menu_open(page: BrowserPage, name: string) {
    await page.wait_for(`${menu_button(name)} !== null`);
    // The items of a closed menu stay for a moment, until the browser sends its `toggle` event.
    await page.wait_for(`document.querySelector('[role=menuitem]') === null`);
    await rows_rest(page);
    await page.press(menu_button(name));
    await page.wait_for(`document.querySelector('[role=menuitem]')?.checkVisibility({ visibilityProperty: true })`);
}

export async function menu_press(page: BrowserPage, name: string, label: string) {
    await menu_open(page, name);
    await page.press(menu_item(label));
}

export async function popup_start() {
    const api = new ApiFake();
    const api_url = await api.start();
    // The test files run at the same time. With the same cache, one of them can remove the files of the other.
    const cache = await mkdtemp(join(tmpdir(), 'linklink-extension-vite-'));
    const website = await createServer({
        cacheDir: cache,
        server: { port: 0, host: '127.0.0.1', hmr: false },
        define: { __API_URL__: JSON.stringify(api_url) },
        logLevel: 'error'
    });
    await website.listen();
    const { port } = website.httpServer!.address() as AddressInfo;
    const browser = await browser_open();

    return {
        api,
        browser,
        /** Opens the save view and waits for the lists. */
        async open(scenario: Scenario, { is_motion_reduced = false } = {}) {
            api.scenario_set(scenario);
            // Without the lists of the scenario before.
            const script_first = `${CHROME_FAKE}\nif (location.protocol === 'http:') localStorage.removeItem('lists');`;
            const page = await browser.page_open({ script_first, is_motion_reduced });
            await page.goto(`http://127.0.0.1:${port}/`);
            await page.wait_for(`document.querySelectorAll('ul[aria-label="Lists"] > li').length > 0`);
            return page;
        },
        /** Opens the popup with only these values in the storage of the browser. Without `tab`, the active tab is `PAGE`. */
        async open_stored(
            stored: Record<string, unknown>,
            tab?: { url: string; title: string },
            tabs_others: { url: string; title: string }[] = []
        ) {
            const storage_set = `if (location.protocol === 'http:' && !sessionStorage.is_started) {
                sessionStorage.is_started = 'true';
                localStorage.clear();
                for (const [key, value] of Object.entries(${JSON.stringify(stored)}))
                    localStorage.setItem(key, JSON.stringify(value));
            }`;
            const page = await browser.page_open({
                script_first: `window.tab_active = ${JSON.stringify(tab)};\nwindow.tabs_others = ${JSON.stringify(tabs_others)};\n${CHROME_FAKE}\n${storage_set}`
            });
            const open_again = () => page.goto(`http://127.0.0.1:${port}/`);
            await open_again();
            return { ...page, open_again };
        },
        async stop() {
            await browser.close();
            await website.close();
            await rm(cache, { recursive: true, force: true });
            api.stop();
        }
    };
}
