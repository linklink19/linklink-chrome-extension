// The popup in a normal page: a local website, a fake API and a small copy of the `chrome` functions that it uses.
import type { AddressInfo } from 'node:net';
import { createServer } from 'vite';
import { browser_open } from '../../browser.ts';
import { ApiFake, type Scenario } from './api_fake.ts';

export const PAGE = { url: 'https://spoons.example/', title: 'Spoon workshop' };

const CHROME_FAKE = `{
    const area = () => {
        const values = {};
        return {
            get: async (key) => (key in values ? { [key]: values[key] } : {}),
            set: async (changes) => void Object.assign(values, changes),
            remove: async (key) => void delete values[key]
        };
    };
    Object.assign((window.chrome ??= {}), {
        tabs: { query: async () => [{ active: true, ...${JSON.stringify(PAGE)} }] },
        action: { setBadgeText: async () => {} },
        storage: { local: area(), session: area() }
    });
}`;

export async function popup_start() {
    const api = new ApiFake();
    const api_url = await api.start();
    const website = await createServer({
        server: { port: 0, host: '127.0.0.1', hmr: false },
        define: { __API_URL__: JSON.stringify(api_url) },
        logLevel: 'error'
    });
    await website.listen();
    const { port } = website.httpServer!.address() as AddressInfo;
    const browser = await browser_open();

    return {
        api,
        /** Opens the save view and waits for the lists. */
        async open(scenario: Scenario, { is_motion_reduced = false } = {}) {
            api.scenario_set(scenario);
            const page = await browser.page_open({ script_first: CHROME_FAKE, is_motion_reduced });
            await page.goto(`http://127.0.0.1:${port}/`);
            await page.wait_for(`document.querySelectorAll('ul[aria-label="Lists"] > li').length > 0`);
            return page;
        },
        /** Opens "Your lists" as a new popup, with only these values in the storage of the browser. */
        async lists_open(stored: Record<string, unknown>) {
            const storage_set = `if (location.protocol === 'http:' && !sessionStorage.is_started) {
                sessionStorage.is_started = 'true';
                localStorage.clear();
                for (const [key, value] of Object.entries(${JSON.stringify(stored)}))
                    localStorage.setItem(key, JSON.stringify(value));
            }`;
            const page = await browser.page_open({ script_first: `${CHROME_FAKE}\n${storage_set}` });
            const open_again = (path = '/lists') => page.goto(`http://127.0.0.1:${port}${path}`);
            await open_again();
            return { ...page, open_again };
        },
        async stop() {
            await browser.close();
            await website.close();
            api.stop();
        }
    };
}
