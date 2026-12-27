// Tests the pins of the popup in Chrome against a fake API.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { menu_button, menu_press, popup_start, rows_rest } from '../save/popup.ts';

const LISTS = ['Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing', 'Recipes'];
const WAIT_MS_MAX = 10_000;
const LIST_ID_ABSENT = '11111111-1111-4111-8111-111111111111';

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

type ListsPage = Awaited<ReturnType<typeof popup.open_stored>>;

const id_of = (name: string) => popup.api.lists.find((list) => list.name === name)!.id;
const ids_of = (names: string[]) => names.map(id_of);
const names_of = (ids: string[]) => ids.map((id) => popup.api.lists.find((list) => list.id === id)?.name);
const pins_account = () => names_of(popup.api.pinned_ids!);
const pin_requests = () => popup.api.operations.filter((operation) => operation.includes(' /pin/'));

/** The rows of the popup, from the top. A star is a pin. */
const ROWS_SHOWN = `[...document.querySelectorAll('ul[aria-label="Lists"] > li')].map((row) =>
    (row.querySelector('a')?.title ?? 'New list') + (row.querySelector('[aria-pressed=true]') ? '*' : ''))`;
const rows_are = (page: ListsPage, names: string[]) =>
    page.wait_for(`JSON.stringify(${ROWS_SHOWN}) === '${JSON.stringify(names)}'`);
/** The pinned lists that the popup shows, from the top. */
const PINS_SHOWN = `${ROWS_SHOWN}.filter((name) => name.endsWith('*')).map((name) => name.slice(0, -1))`;
const pin = (page: ListsPage, name: string) => menu_press(page, name, 'Pin to the top');
const unpin = (page: ListsPage, name: string) => menu_press(page, name, 'Unpin');
const pins_are = (page: ListsPage, names: string[]) =>
    page.wait_for(`JSON.stringify(${PINS_SHOWN}) === '${JSON.stringify(names)}'`);
const pins_local = (page: ListsPage) =>
    page.evaluate<string[]>(`JSON.parse(localStorage.getItem('pinned_lili_ids') ?? '[]')`);
const error_is = (page: ListsPage, text: string) =>
    page.wait_for(
        `[...document.querySelectorAll('[role="alert"]')].some(({ innerText }) => innerText.includes('${text}'))`
    );
const error_text = (page: ListsPage) =>
    page.evaluate<string>(
        `[...document.querySelectorAll('[role="alert"]')].map(({ innerText }) => innerText).join('')`
    );

interface Start {
    lists?: string[];
    /** The names of the lists that the account has pinned. Null: an API without pins. */
    account?: string[] | null;
    /** The names of the lists that are pinned only in the browser. */
    local?: string[];
    local_ids_absent?: string[];
}

async function operation_wait(operation: string) {
    const end_ms = performance.now() + WAIT_MS_MAX;
    while (!popup.api.operations.includes(operation)) {
        assert.ok(performance.now() < end_ms, `No request: ${operation}`);
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
}

/** Opens the popup, runs the test, and checks that the popup had no exception. */
async function run(start: Start, body: (page: ListsPage) => Promise<void>, prepare = () => {}) {
    const { lists = LISTS, account = [], local = [], local_ids_absent = [] } = start;
    popup.api.scenario_set({ lists, inbox: [] });
    popup.api.pinned_ids = account && ids_of(account);
    prepare();
    const page = await popup.open_stored({ pinned_lili_ids: [...local_ids_absent, ...ids_of(local)] });
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

// The user sees the sequence of the website, and a pin from there without another view.
test('the pins of the account are at the top in their sequence', () =>
    run({ account: ['Skiing', 'Mushrooms of Europe'] }, async (page) => {
        await rows_are(page, ['Skiing*', 'Mushrooms of Europe*', 'Spoon carving', 'Shoemaking', 'Recipes']);
        popup.api.pinned_ids = ids_of(['Recipes']);
        await page.open_again();
        await rows_are(page, ['Recipes*', 'Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing']);
    }));

// To save the website is more important than the sequence of the lists.
test('the lists show if the pins do not load', () =>
    run({ account: ['Skiing'] }, async (page) => {
        await pins_are(page, ['Skiing']);
        popup.api.failures.add('GET /pin/');
        await page.open_again();
        await rows_are(page, ['Skiing*', 'Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Recipes']);
        assert.equal(await error_text(page), '');
    }));

// The website shows such a pin too. The user cannot add a link there, so the click must not try it.
test('a pinned list of someone else', () =>
    run(
        { account: ['Skiing', 'Recipes'] },
        async (page) => {
            await pins_are(page, ['Skiing', 'Recipes']);
            await page.press(`document.querySelector('a[aria-label^="Open Skiing"]')`);
            await page.wait_for(`document.querySelector('h1').innerText === 'Skiing'`);
            assert.ok(!popup.api.operations.includes('POST /inbox/links'));
            await page.open_again();
            // The popup opens the last list again.
            await page.wait_for(`document.querySelector('h1')?.innerText === 'Skiing'`);
            await page.press(`document.querySelector('header a[href="/"]')`);
            await pins_are(page, ['Skiing', 'Recipes']);
            await unpin(page, 'Skiing');
            await pins_are(page, ['Recipes']);
            await operation_wait(`DELETE /pin/${id_of('Skiing')}`);
            assert.deepEqual(pins_account(), ['Recipes']);
        },
        () => (popup.api.list_foreign = 'Skiing')
    ));

test('the menu opens a list here and on the website', () =>
    run({}, async (page) => {
        await menu_press(page, 'Shoemaking', 'Open on website');
        await page.wait_for(`window.url_created?.endsWith('/lili/${id_of('Shoemaking')}')`);
        await menu_press(page, 'Shoemaking', 'Open list');
        await page.wait_for(`document.querySelector('h1').innerText === 'Shoemaking'`);
        assert.equal(
            await page.evaluate(`document.querySelectorAll('main .overflow-y-scroll a[target="_blank"]').length`),
            3
        );
        // Nothing of this saves the website.
        assert.ok(!popup.api.operations.some((operation) => operation.startsWith('POST ')));
    }));

// The Tab key goes from a row to its menu, and the focus stays with the list that moves.
test('the keyboard pins a list', () =>
    run({}, async (page) => {
        await page.wait_for(`${menu_button('Skiing')} !== null`);
        await page.evaluate(`document.querySelector('input').focus()`);
        for (let index = 0; index < 4; index++) await page.key('ArrowDown');
        await page.key('Tab');
        await page.key('Tab');
        assert.equal(await page.evaluate(`document.activeElement.ariaLabel`), 'Actions for Skiing');
        await page.key('Enter');
        await page.wait_for(`document.activeElement.innerText.trim() === 'Open list'`);
        await page.key('ArrowDown');
        await page.key('Enter');
        await pins_are(page, ['Skiing']);
        await operation_wait('POST /pin/');
        await page.wait_for(`document.activeElement.ariaLabel === 'Actions for Skiing'`);
    }));

test('the pin of a row', () =>
    run({ account: ['Recipes'] }, async (page) => {
        const button = (name: string) => `document.querySelector('button[aria-label="Pin ${name}"]')`;
        await page.wait_for(`${button('Skiing')} !== null`);
        const [color, color_list] = await page.evaluate<string[]>(
            `[getComputedStyle(${button('Skiing')}).color, getComputedStyle(${button('Skiing')}.querySelector('.squircle')).backgroundColor]`
        );
        assert.equal(color, color_list);
        await page.press(button('Skiing'));
        await pins_are(page, ['Recipes', 'Skiing']);
        await operation_wait('POST /pin/');
        await rows_rest(page);
        await page.press(button('Recipes'));
        await pins_are(page, ['Skiing']);
        await operation_wait(`DELETE /pin/${id_of('Recipes')}`);
        assert.deepEqual(pins_account(), ['Skiing']);
        // The keyboard reaches the pin, before the name of its row.
        await page.evaluate(`document.querySelector('a[aria-label^="Open Skiing"]').previousElementSibling.focus()`);
        assert.equal(await page.evaluate(`document.activeElement.ariaLabel`), 'Pin Skiing');
    }));

// Without a movement, the user loses the row that was under the pointer. A filter must not move rows.
test('a pinned row moves to its place, and a filter moves nothing', () =>
    run({}, async (page) => {
        const moves = `document.getAnimations().filter(({ effect }) =>
            effect.target.matches('li') && effect.getTiming().duration > 0).length`;
        await page.wait_for(`${menu_button('Recipes')} !== null`);
        await page.evaluate(
            `void (window.moves_max = 0, setInterval(() => (window.moves_max = Math.max(window.moves_max, ${moves})), 5))`
        );
        await pin(page, 'Recipes');
        await rows_are(page, ['Recipes*', 'Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing']);
        await page.wait_for('window.moves_max === 5');
        await rows_rest(page);
        await page.evaluate('void (window.moves_max = 0)');
        await page.evaluate(`document.querySelector('input').focus()`);
        await page.type('s');
        await page.wait_for(`${ROWS_SHOWN}.length < 5 || ${ROWS_SHOWN}[0] !== 'Recipes*'`);
        assert.equal(await page.evaluate('window.moves_max'), 0);
    }));

// The button must not wait for the API.
test('the button changes the pins of the account at once', () =>
    run({ account: ['Skiing'] }, async (page) => {
        await pins_are(page, ['Skiing']);
        const release_add = popup.api.hold('POST /pin/');
        await pin(page, 'Recipes');
        await pins_are(page, ['Skiing', 'Recipes']);
        assert.deepEqual(pins_account(), ['Skiing']);
        // The second change waits for the first one.
        await unpin(page, 'Skiing');
        await pins_are(page, ['Recipes']);
        release_add();
        await page.wait_for(`localStorage.pinned_lili_ids_account === '${JSON.stringify(ids_of(['Recipes']))}'`);
        assert.deepEqual(pins_account(), ['Recipes']);
        await pins_are(page, ['Recipes']);
        assert.deepEqual(await pins_local(page), []);
    }));

// The user must not believe in a pin that the account does not have.
test('a change that fails goes back with an error', () =>
    run({ account: ['Skiing', 'Recipes'] }, async (page) => {
        await pins_are(page, ['Skiing', 'Recipes']);
        popup.api.failures = new Set(['POST /pin/', `DELETE /pin/${id_of('Skiing')}`]);
        for (const change of [() => pin(page, 'Shoemaking'), () => unpin(page, 'Skiing')]) {
            await change();
            await error_is(page, 'LinkLink has a problem');
            await pins_are(page, ['Skiing', 'Recipes']);
        }
        popup.api.failures.clear();
        await unpin(page, 'Skiing');
        await pins_are(page, ['Recipes']);
        assert.equal(await error_text(page), '');
    }));

// The API answers without an error, but it leaves out the list.
test('a pin for a list that does not exist any more', () =>
    run({}, async (page) => {
        await page.wait_for(`${menu_button('Skiing')} !== null`);
        popup.api.lists = popup.api.lists.filter(({ name }) => name !== 'Skiing');
        await pin(page, 'Skiing');
        await error_is(page, 'This list does not exist any more');
        await pins_are(page, []);
    }));

// The first opening moves the pins, and the second one has nothing to move.
test('the pins of the browser move to the account one time', () =>
    run({ local: ['Skiing', 'Spoon carving'] }, async (page) => {
        await pins_are(page, ['Skiing', 'Spoon carving']);
        assert.deepEqual(pins_account(), ['Skiing', 'Spoon carving']);
        assert.deepEqual(await pins_local(page), []);

        // The user takes one off on the website. It must not come back.
        popup.api.pinned_ids = ids_of(['Spoon carving']);
        popup.api.operations = [];
        await page.open_again();
        await pins_are(page, ['Spoon carving']);
        assert.deepEqual(pin_requests(), ['GET /pin/']);
        assert.deepEqual(pins_account(), ['Spoon carving']);
    }));

// Each computer had its own pins. The account gets all of them.
test('the pins of a second computer add up', () =>
    run({ account: ['Recipes', 'Skiing'], local: ['Shoemaking', 'Skiing'] }, async (page) => {
        await pins_are(page, ['Recipes', 'Skiing', 'Shoemaking']);
        assert.deepEqual(pins_account(), ['Recipes', 'Skiing', 'Shoemaking']);
        assert.deepEqual(await pins_local(page), []);
    }));

// Without this, the extension would send the old pin at each opening.
test('a pin of a list that does not exist any more goes away', () =>
    run({ local: ['Skiing'], local_ids_absent: [LIST_ID_ABSENT] }, async (page) => {
        await pins_are(page, ['Skiing']);
        assert.deepEqual(pins_account(), ['Skiing']);
        assert.deepEqual(await pins_local(page), []);
    }));

// The API refuses all pins of a request if one is too many.
test('more pins than the account can have', () => {
    const lists = Array.from({ length: 103 }, (_, index) => `List ${index + 1}.`);
    const [account, local] = [lists.slice(0, 98), lists.slice(98)];
    return run({ lists, account, local }, async (page) => {
        await pins_are(page, lists);
        assert.deepEqual(pins_account(), lists.slice(0, 100));
        assert.deepEqual(await pins_local(page), ids_of(lists.slice(100)));
        assert.equal(await error_text(page), '');

        // A full account sends nothing at the next opening.
        popup.api.operations = [];
        await page.open_again();
        await operation_wait('GET /pin/');
        await pins_are(page, lists);
        await unpin(page, lists[102]);
        await pins_are(page, lists.slice(0, 102));
        await operation_wait(`DELETE /pin/${id_of(lists[102])}`);
        assert.deepEqual(pin_requests(), ['GET /pin/', `DELETE /pin/${id_of(lists[102])}`]);

        await pin(page, lists[102]);
        await error_is(page, 'You can pin up to 100 lists.');
        await pins_are(page, lists.slice(0, 102));

        // A free place goes to a pin that is still in the browser.
        await unpin(page, lists[0]);
        await page.wait_for(`JSON.parse(localStorage.pinned_lili_ids_account).length === 99`);
        await page.open_again();
        await page.wait_for(`JSON.parse(localStorage.pinned_lili_ids_account).length === 100`);
        await pins_are(page, lists.slice(1, 102));
        assert.deepEqual(await pins_local(page), ids_of([lists[101]]));
    });
});

// The pins stay in the browser until the account has them.
test('a move that fails happens at the next opening', () =>
    run(
        { account: ['Recipes'], local: ['Skiing'] },
        async (page) => {
            await pins_are(page, ['Recipes', 'Skiing']);
            assert.deepEqual(await pins_local(page), ids_of(['Skiing']));
            assert.equal(await error_text(page), '');
            popup.api.failures.clear();
            await page.open_again();
            await page.wait_for(`localStorage.pinned_lili_ids === '[]'`);
            await pins_are(page, ['Recipes', 'Skiing']);
            assert.deepEqual(pins_account(), ['Recipes', 'Skiing']);
        },
        () => popup.api.failures.add('POST /pin/')
    ));

// Without a login, no request can work. The lists load after the user logs in.
test('the pins stay in the browser without a login', () =>
    run(
        { local: ['Skiing'] },
        async (page) => {
            await page.wait_for(`document.body.innerText.includes('Log in')`);
            assert.deepEqual(await pins_local(page), ids_of(['Skiing']));
            popup.api.is_logged_in = true;
            await page.open_again();
            await page.wait_for(`localStorage.pinned_lili_ids === '[]'`);
            await pins_are(page, ['Skiing']);
            assert.deepEqual(pins_account(), ['Skiing']);
        },
        () => (popup.api.is_logged_in = false)
    ));

for (const failure of ['GET /inbox', 'GET /pin/']) {
    test(`the pins stay in the browser if this fails: ${failure}`, () =>
        run(
            { local: ['Skiing'] },
            async (page) => {
                await pins_are(page, ['Skiing']);
                assert.deepEqual(await pins_local(page), ids_of(['Skiing']));
                assert.deepEqual(pins_account(), []);
                popup.api.failures.clear();
                await page.open_again();
                await page.wait_for(`localStorage.pinned_lili_ids === '[]'`);
                await pins_are(page, ['Skiing']);
                assert.deepEqual(pins_account(), ['Skiing']);
            },
            () => popup.api.failures.add(failure)
        ));
}

// Production can still have the API without pins when the store has the new extension.
test('an API without pins', () =>
    run({ account: null, local: ['Skiing'] }, async (page) => {
        await pins_are(page, ['Skiing']);
        await pin(page, 'Recipes');
        await pins_are(page, ['Skiing', 'Recipes']);
        await unpin(page, 'Skiing');
        await pins_are(page, ['Recipes']);
        await page.open_again();
        await pins_are(page, ['Recipes']);
        assert.equal(await error_text(page), '');
        assert.deepEqual(pin_requests(), []);

        // The API gets the pins later.
        popup.api.pinned_ids = [];
        await page.open_again();
        await page.wait_for(`localStorage.pinned_lili_ids === '[]'`);
        await pins_are(page, ['Recipes']);
        assert.deepEqual(pins_account(), ['Recipes']);
    }));
