// Tests the way from one list to a different one, with no other view between them.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { find, menu_item, popup_start, row, row_open } from '../save/popup.ts';

const INBOX = ['https://example.com/a', 'https://example.com/b', 'https://example.com/c'];
/** Time for a late answer to do damage. */
const LATE_MS = 200;

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

type ListPage = Awaited<ReturnType<typeof popup.open_stored>>;

const list_of = (name: string) => popup.api.lists.find((list) => list.name === name)!;
const operation_of = (name: string) => `GET /lili/${list_of(name).id}`;
const LINK_INBOX = `document.querySelector('header a[aria-label^="Inbox"]')`;
const TITLE = `document.querySelector('main h1')?.innerText`;
const URLS_SHOWN = `[...document.querySelectorAll('main a[href^="https://example.com/"]')].map(({ href }) => href)`;

async function list_is(page: ListPage, title: string, urls: string[]) {
    await page.wait_for(`${TITLE} === '${title}'`);
    await page.wait_for(`JSON.stringify([...new Set(${URLS_SHOWN})]) === '${JSON.stringify(urls)}'`);
}
const inbox_is = (page: ListPage) => list_is(page, 'Inbox', INBOX);
const skiing_is = (page: ListPage) =>
    list_is(
        page,
        'Skiing',
        list_of('Skiing').links.map(({ url }) => url!)
    );
const id_open_is = (page: ListPage, id: string) =>
    page.wait_for(`localStorage.getItem('lili_id_open') === '${JSON.stringify(id)}'`);
const late_wait = () => new Promise((resolve) => setTimeout(resolve, LATE_MS));

/** Opens the list "Skiing" from the save view, runs the test, and checks that the popup had no exception. */
async function run(body: (page: ListPage) => Promise<void>, prepare = () => {}) {
    popup.api.scenario_set({ lists: ['Spoon carving', 'Skiing'], inbox: INBOX });
    prepare();
    const page = await popup.open_stored({});
    await page.wait_for(`${row('Skiing')} !== undefined && ${LINK_INBOX}?.checkVisibility()`);
    await page.press(row_open('Skiing'));
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

test('the inbox replaces an open list, and the next popup opens the inbox', () =>
    run(async (page) => {
        await skiing_is(page);
        await id_open_is(page, list_of('Skiing').id);
        await page.press(LINK_INBOX);
        await inbox_is(page);
        await id_open_is(page, popup.api.inbox.id);
        await page.open_again();
        await inbox_is(page);
    }));

test('a list replaces the open inbox, and the next popup opens the list', () =>
    run(async (page) => {
        await skiing_is(page);
        await page.press(LINK_INBOX);
        await inbox_is(page);
        await id_open_is(page, popup.api.inbox.id);
        await page.evaluate('history.back()');
        await skiing_is(page);
        await id_open_is(page, list_of('Skiing').id);
        await page.open_again();
        await skiing_is(page);
    }));

for (const [text, prepare] of [
    ['a late answer', () => {}],
    // For a list that is gone, the popup forgets the open list.
    ['a late error', () => (popup.api.lists = popup.api.lists.filter(({ name }) => name !== 'Skiing'))]
] as const)
    test(`${text} for the first list does not change the inbox`, () => {
        let answer = () => {};
        let operation = '';
        return run(
            async (page) => {
                await popup.api.wait(() => popup.api.operations.includes(operation));
                await page.press(LINK_INBOX);
                await inbox_is(page);
                await id_open_is(page, popup.api.inbox.id);
                prepare();
                answer();
                await late_wait();
                await inbox_is(page);
                await id_open_is(page, popup.api.inbox.id);
                await page.open_again();
                await inbox_is(page);
            },
            () => {
                operation = operation_of('Skiing');
                answer = popup.api.hold(operation);
            }
        );
    });

test('a late deletion of the first list does not close the inbox', () =>
    run(async (page) => {
        await skiing_is(page);
        const operation = `DELETE /lili/${list_of('Skiing').id}`;
        const answer = popup.api.hold(operation);
        await page.press(`document.querySelector('button[aria-label="Actions for this list"]')`);
        await page.wait_for(`${menu_item('Delete list…')}?.checkVisibility({ visibilityProperty: true })`);
        await page.press(menu_item('Delete list…'));
        await page.wait_for(`document.querySelector('dialog[open]') !== null`);
        await page.press(find('dialog[open] button', 'Delete list'));
        await popup.api.wait(() => popup.api.operations.includes(operation));
        await page.press(find('dialog[open] button', 'Cancel'));
        await page.wait_for(`document.querySelector('dialog[open]') === null`);
        await page.press(LINK_INBOX);
        await inbox_is(page);
        answer();
        await late_wait();
        await inbox_is(page);
        await id_open_is(page, popup.api.inbox.id);
    }));
