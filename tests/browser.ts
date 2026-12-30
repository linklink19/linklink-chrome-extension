// Drives the installed Chrome with real mouse and key events, over the DevTools protocol.
import { type ChildProcess, spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable, Writable } from 'node:stream';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const START_MS_MAX = 20_000;
const WAIT_MS_MAX = 10_000;
const WAIT_STEP_MS = 25;
const KEY_CODES: Record<string, number> = { Enter: 13, Escape: 27, ArrowUp: 38, ArrowDown: 40, Tab: 9 };
/** The size of the popup. */
const VIEWPORT = { width: 560, height: 600, deviceScaleFactor: 2, mobile: false };

export type Browser = Awaited<ReturnType<typeof browser_open>>;
export type BrowserPage = Awaited<ReturnType<typeof page_connect>>;

interface PageOptions {
    /** Runs in each new document before its own scripts. */
    script_first: string;
    is_motion_reduced?: boolean;
    viewport?: typeof VIEWPORT;
}

/** With `has_extensions`, `extension_load` works. Chrome permits it only over a pipe. */
export async function browser_open({ has_extensions = false } = {}) {
    const profile = await mkdtemp(join(tmpdir(), 'linklink-extension-test-'));
    const options = [
        '--headless=new',
        '--remote-debugging-port=0',
        `--user-data-dir=${profile}`,
        '--no-first-run',
        ...(has_extensions ? ['--remote-debugging-pipe', '--enable-unsafe-extension-debugging'] : []),
        'about:blank'
    ];
    const chrome = spawn(CHROME, options, {
        stdio: ['ignore', 'ignore', 'pipe', ...(has_extensions ? (['pipe', 'pipe'] as const) : [])]
    });
    const { host } = new URL(await address_read(chrome));

    return {
        async page_open(options: PageOptions) {
            const target = await fetch(`http://${host}/json/new?about:blank`, { method: 'PUT' });
            const { id, webSocketDebuggerUrl } = await target.json();
            const page = await page_connect(webSocketDebuggerUrl, options);
            return { ...page, close: () => fetch(`http://${host}/json/close/${id}`) };
        },
        /** Installs the extension of a folder and gives its id. */
        async extension_load(path: string): Promise<string> {
            const [, , , input, output] = chrome.stdio as [null, null, Readable, Writable, Readable];
            const answer = new Promise<string>((resolve, reject) => {
                let text = '';
                const timer = setTimeout(() => reject(new Error('Chrome does not load the extension')), START_MS_MAX);
                output.on('data', (data) => {
                    text += data;
                    if (!text.includes('\0')) return;
                    clearTimeout(timer);
                    resolve(text.split('\0')[0]);
                });
            });
            input.write(`${JSON.stringify({ id: 1, method: 'Extensions.loadUnpacked', params: { path } })}\0`);
            const { result, error } = JSON.parse(await answer);
            if (error) throw new Error(error.message);
            return result.id;
        },
        async close() {
            const exit = new Promise((resolve) => chrome.once('exit', resolve));
            chrome.kill();
            await exit;
            // The updater of Chrome can still have the stream. Node would wait until the updater ends.
            chrome.stderr!.destroy();
            await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        }
    };
}

const address_read = (chrome: ChildProcess): Promise<string> =>
    new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Chrome does not start')), START_MS_MAX);
        chrome.once('error', reject);
        chrome.stderr!.on('data', (data) => {
            const match = /ws:\/\/[^\s]+/.exec(String(data));
            if (!match) return;
            clearTimeout(timer);
            resolve(match[0]);
        });
    });

async function page_connect(
    address: string,
    { script_first, is_motion_reduced = false, viewport = VIEWPORT }: PageOptions
) {
    const socket = new WebSocket(address);
    await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
    const answers = new Map<number, { resolve: (result: never) => void; reject: (error: Error) => void }>();
    /** The exceptions of the page. */
    const errors: string[] = [];
    let id_next = 1;
    socket.addEventListener('message', ({ data }) => {
        const { id, method, params, result, error } = JSON.parse(data);
        if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description);
        const answer = answers.get(id);
        if (!answer) return;
        answers.delete(id);
        if (error) answer.reject(new Error(error.message));
        else answer.resolve(result as never);
    });
    const send = <T>(method: string, params = {}): Promise<T> =>
        new Promise((resolve, reject) => {
            answers.set(id_next, { resolve, reject });
            socket.send(JSON.stringify({ id: id_next++, method, params }));
        });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await send('Emulation.setDeviceMetricsOverride', viewport);
    const motion = { name: 'prefers-reduced-motion', value: is_motion_reduced ? 'reduce' : 'no-preference' };
    await send('Emulation.setEmulatedMedia', { features: [motion] });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: script_first });

    async function evaluate<T>(expression: string): Promise<T> {
        const { result, exceptionDetails } = await send<{
            result: { value: T };
            exceptionDetails?: { text: string; exception?: { description?: string } };
        }>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
    }

    async function wait_for(expression: string) {
        const end_ms = performance.now() + WAIT_MS_MAX;
        while (performance.now() < end_ms) {
            // The page can be between two documents.
            if (await evaluate(expression).catch(() => false)) return;
            await new Promise((resolve) => setTimeout(resolve, WAIT_STEP_MS));
        }
        throw new Error(`Not true after ${WAIT_MS_MAX} ms: ${expression}`);
    }

    /** `element` is a JavaScript expression. Fails if a different element covers its center. */
    async function hover(element: string) {
        const point = await evaluate<{ x: number; y: number }>(`(() => {
            const element = ${element};
            element.scrollIntoView({ block: 'nearest' });
            const { x, y, width, height } = element.getBoundingClientRect();
            const point = { x: x + width / 2, y: y + height / 2 };
            if (!element.contains(document.elementFromPoint(point.x, point.y)))
                throw new Error('Covered or hidden: ' + element.outerHTML.slice(0, 200));
            return point;
        })()`);
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
        return point;
    }

    async function press(element: string, click_count = 1) {
        const point = await hover(element);
        for (let clickCount = 1; clickCount <= click_count; clickCount++) {
            const mouse = { ...point, button: 'left', clickCount };
            await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...mouse });
            await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...mouse });
        }
    }

    async function key(name: string) {
        const text = name === 'Enter' ? '\r' : undefined;
        const event = { key: name, code: name, windowsVirtualKeyCode: KEY_CODES[name] };
        await send('Input.dispatchKeyEvent', { type: 'keyDown', text, ...event });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    }

    return {
        errors,
        evaluate,
        wait_for,
        hover,
        press,
        key,
        pointer_move: (x: number, y: number) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }),
        type: (text: string) => send('Input.insertText', { text }),
        goto: (url: string) => send('Page.navigate', { url }),
        async screenshot(path: string) {
            const { data } = await send<{ data: string }>('Page.captureScreenshot', { format: 'png' });
            await writeFile(path, Buffer.from(data, 'base64'));
        }
    };
}
