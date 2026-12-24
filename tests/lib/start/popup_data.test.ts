import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { popup_data_read } from '../../../src/lib/start/popup_data.ts';
import { stored_parse } from '../../../src/lib/start/stored.ts';

const LIST_ID = 'list';
const READ_MS_MAX = 20;
const page = { url: 'https://example.com/', name: 'Example' };
const background_save = {
    page,
    link: { id: 'link' },
    list: { id: 'inbox', name: 'Inbox', is_inbox: true },
    link_is_new: true,
    suggestion: null
};

let session: Record<string, unknown>;
let local: Record<string, unknown>;

const area = (values: () => Record<string, unknown>) => ({
    get: async (key: string) => ({ [key]: values()[key] }),
    set: async (changes: object) => void Object.assign(values(), changes),
    remove: async (key: string) => void delete values()[key]
});

beforeEach(() => {
    session = {};
    local = {};
    console.warn = () => {};
    const chrome = {
        tabs: { query: async () => [{ active: true, url: page.url, title: page.name }] },
        storage: { session: area(() => session), local: area(() => local) },
        action: { setBadgeText: async () => {} }
    };
    Object.assign(globalThis, { chrome });
});

const read = () => popup_data_read(LIST_ID, READ_MS_MAX);

test('the last list opens again without news', async () => {
    const data = await read();
    assert.equal(data.lili_id_reopen, LIST_ID);
    assert.equal(data.has_error, false);
});

// The first popup after the shortcut shows the result, the second one the last list.
test('the result of the shortcut shows one time', async () => {
    session = { background_save, save_view_wanted: true };
    const first = await read();
    assert.deepEqual(first.background_save, background_save);
    assert.equal(first.lili_id_reopen, null);
    const second = await read();
    assert.equal(second.background_save, null);
    assert.equal(second.lili_id_reopen, LIST_ID);
});

// Each of these left an empty popup before.
const breaks: Record<string, (answer: () => Promise<never>) => void> = {
    tabs: (answer) => Object.assign(chrome.tabs, { query: answer }),
    session: (answer) => Object.assign(chrome.storage.session, { get: answer }),
    local: (answer) => Object.assign(chrome.storage.local, { get: answer })
};
for (const [name, break_part] of Object.entries(breaks)) {
    for (const [kind, answer] of Object.entries({
        fails: () => Promise.reject(new Error('broken')),
        'never answers': () => new Promise<never>(() => {})
    })) {
        test(`${name} ${kind}`, async () => {
            break_part(answer);
            const data = await read();
            assert.equal(data.has_error, true);
            assert.equal(data.lili_id_reopen, null);
        });
    }
}

test('a badge that stays does not stop the popup', async () => {
    session = { background_save };
    Object.assign(chrome.action, { setBadgeText: () => Promise.reject(new Error('broken')) });
    const data = await read();
    assert.deepEqual(data.background_save, background_save);
    assert.equal(data.has_error, false);
});

test('stored data with an unknown shape is left out', async () => {
    for (const saved of [{}, { page, link: { id: 'link' } }, 'text', null]) {
        session = { background_save: saved };
        assert.equal((await read()).background_save, null);
    }
    local = { saves_failed: { a: 1 } };
    assert.deepEqual((await read()).pages_failed, []);
    local = { saves_failed: [null, page, {}] };
    assert.deepEqual((await read()).pages_failed, [page]);
});

test('stored text that is not valid gives the initial value', () => {
    for (const json of [null, '{bad', '{}', 'null']) assert.deepEqual(stored_parse(json, Array.isArray, ['a']), ['a']);
    assert.deepEqual(stored_parse('["b"]', Array.isArray, ['a']), ['b']);
});
