// Tests the pins of the popup in Chrome against a fake API.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { popup_start } from '../save/popup.ts';

const LISTS = ['Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing', 'Recipes'];
const WAIT_MS_MAX = 10_000;
const LIST_ID_ABSENT = '11111111-1111-4111-8111-111111111111';

let popup: Awaited<ReturnType<typeof popup_start>>;
before(async () => (popup = await popup_start()));
after(() => popup?.stop());

type ListsPage = Awaited<ReturnType<typeof popup.lists_open>>;

const id_of = (name: string) => popup.api.lists.find((list) => list.name === name)!.id;
const ids_of = (names: string[]) => names.map(id_of);
const names_of = (ids: string[]) => ids.map((id) => popup.api.lists.find((list) => list.id === id)?.name);
const pins_account = () => names_of(popup.api.pinned_ids!);
const pin_requests = () => popup.api.operations.filter((operation) => operation.includes(' /pin/'));

const pin = (name: string) => `document.querySelector('button[aria-label="Pin ${name}"]')`;
/** The pinned lists that the popup shows, from the top. */
const PINS_SHOWN = `[...document.querySelectorAll('button[aria-pressed="true"]')].map((button) =>
    button.ariaLabel.replace('Pin ', ''))`;
const pins_are = (page: ListsPage, names: string[]) =>
    page.wait_for(`JSON.stringify(${PINS_SHOWN}) === '${JSON.stringify(names)}'`);
const pins_local = (page: ListsPage) =>
    page.evaluate<string[]>(`JSON.parse(localStorage.getItem('pinned_lili_ids') ?? '[]')`);
const error_is = (page: ListsPage, text: string) =>
    page.wait_for(`document.querySelector('[role="alert"]').innerText.includes('${text}')`);
const error_text = (page: ListsPage) => page.evaluate<string>(`document.querySelector('[role="alert"]').innerText`);

interface Start {
    lists?: string[];
    /** The names of the lists that the account has pinned. Null: an API without pins. */
    account?: string[] | null;
    /** The names of the lists that are pinned only in the browser. */
    local?: string[];
    local_ids_absent?: string[];
    /** The popup was open before, so it shows the lists before the API answers. */
    is_known?: boolean;
}

async function operation_wait(operation: string) {
    const end_ms = performance.now() + WAIT_MS_MAX;
    while (!popup.api.operations.includes(operation)) {
        assert.ok(performance.now() < end_ms, `No request: ${operation}`);
        await new Promise((resolve) => setTimeout(resolve, 10));
    }
}

/** Opens "Your lists", runs the test, and checks that the popup had no exception. */
async function run(start: Start, body: (page: ListsPage) => Promise<void>, prepare = () => {}) {
    const { lists = LISTS, account = [], local = [], local_ids_absent = [], is_known = false } = start;
    popup.api.scenario_set({ lists, inbox: [] });
    popup.api.pinned_ids = account && ids_of(account);
    prepare();
    const page = await popup.lists_open({
        pinned_lili_ids: [...local_ids_absent, ...ids_of(local)],
        ...(is_known && { inbox: popup.api.output(popup.api.inbox), user_lilis: popup.api.lists.map(popup.api.output) })
    });
    await body(page);
    assert.deepEqual(page.errors, []);
    await page.close();
}

// The user sees the sequence of the website, not the one of the lists.
test('the pins of the account are at the top in their sequence', () =>
    run({ account: ['Skiing', 'Mushrooms of Europe'] }, async (page) => {
        await pins_are(page, ['Skiing', 'Mushrooms of Europe']);
        const names = await page.evaluate(
            `[...document.querySelectorAll('li > a')].map((a) => a.innerText.split('\\n')[0])`
        );
        assert.deepEqual(names, ['Inbox', 'Skiing', 'Mushrooms of Europe', 'Spoon carving', 'Shoemaking', 'Recipes']);
    }));

/** The rows of the save view, from the top. A star is a pin. */
const TARGETS_SHOWN = `[...document.querySelectorAll('ul[aria-label="Lists"] > li')].map((row) =>
    row.querySelector('span[title]').title + (row.querySelector('.fa-thumbtack') ? '*' : ''))`;
const targets_are = (page: ListsPage, names: string[]) =>
    page.wait_for(`JSON.stringify(${TARGETS_SHOWN}) === '${JSON.stringify(names)}'`);

// The popup opens with the save view, so a pin that shows only in "Your lists" seems to do nothing.
test('the save view has the pins of the account at the top', () =>
    run({ account: ['Skiing', 'Mushrooms of Europe'] }, async (page) => {
        await page.open_again('/');
        await targets_are(page, ['Skiing*', 'Mushrooms of Europe*', 'Spoon carving', 'Shoemaking', 'Recipes']);

        await page.open_again();
        await page.wait_for(pin('Recipes') + ' !== null');
        await page.press(pin('Recipes'));
        await operation_wait('POST /pin/');
        await page.press(pin('Skiing'));
        await page.wait_for(
            `localStorage.pinned_lili_ids_account === '${JSON.stringify(ids_of(['Mushrooms of Europe', 'Recipes']))}'`
        );
        // The website takes one off. The save view must not wait for a visit of "Your lists".
        popup.api.pinned_ids = ids_of(['Recipes']);
        await page.open_again('/');
        await targets_are(page, ['Recipes*', 'Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Skiing']);
    }));

// To save the website is more important than the sequence of the lists.
test('the save view shows the lists if the pins do not load', () =>
    run({ account: ['Skiing'] }, async (page) => {
        await pins_are(page, ['Skiing']);
        popup.api.failures.add('GET /pin/');
        await page.open_again('/');
        await targets_are(page, ['Skiing*', 'Spoon carving', 'Mushrooms of Europe', 'Shoemaking', 'Recipes']);
        assert.equal(await page.evaluate(`document.querySelectorAll('[role="alert"]:not(:empty)').length`), 0);
    }));

// The start page of the website shows such a pin too.
test('a pinned list of someone else', () =>
    run(
        { account: ['Skiing', 'Recipes'] },
        async (page) => {
            await pins_are(page, ['Skiing', 'Recipes']);
            await page.press(pin('Skiing'));
            await pins_are(page, ['Recipes']);
            await operation_wait(`DELETE /pin/${id_of('Skiing')}`);
            assert.deepEqual(pins_account(), ['Recipes']);
        },
        () => (popup.api.list_foreign = 'Skiing')
    ));

// The button must not wait for the API.
test('the button changes the pins of the account at once', () =>
    run({ account: ['Skiing'] }, async (page) => {
        await pins_are(page, ['Skiing']);
        const release_add = popup.api.hold('POST /pin/');
        await page.press(pin('Recipes'));
        await pins_are(page, ['Skiing', 'Recipes']);
        assert.deepEqual(pins_account(), ['Skiing']);
        // The second change waits for the first one.
        await page.press(pin('Skiing'));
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
        for (const name of ['Shoemaking', 'Skiing']) {
            await page.press(pin(name));
            await error_is(page, 'LinkLink has a problem');
            await pins_are(page, ['Skiing', 'Recipes']);
        }
        popup.api.failures.clear();
        await page.press(pin('Skiing'));
        await pins_are(page, ['Recipes']);
        assert.equal(await error_text(page), '');
    }));

// The API answers without an error, but it leaves out the list.
test('a pin for a list that does not exist any more', () =>
    run({}, async (page) => {
        await page.wait_for(pin('Skiing') + ' !== null');
        popup.api.lists = popup.api.lists.filter(({ name }) => name !== 'Skiing');
        await page.press(pin('Skiing'));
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
        await page.press(pin(lists[102]));
        await pins_are(page, lists.slice(0, 102));
        await operation_wait(`DELETE /pin/${id_of(lists[102])}`);
        assert.deepEqual(pin_requests(), ['GET /pin/', `DELETE /pin/${id_of(lists[102])}`]);

        await page.press(pin(lists[102]));
        await error_is(page, 'You can pin up to 100 lists.');
        await pins_are(page, lists.slice(0, 102));

        // A free place goes to a pin that is still in the browser.
        await page.press(pin(lists[0]));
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

for (const failure of ['GET /inbox', 'GET /lili/', 'GET /pin/']) {
    test(`the pins stay in the browser if this fails: ${failure}`, () =>
        run(
            { local: ['Skiing'] },
            async (page) => {
                await error_is(page, 'LinkLink has a problem');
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

// The user takes a pin off while the extension moves it, so the account must not keep it.
test('a change during the move', () => {
    let release = () => {};
    return run(
        { local: ['Skiing', 'Recipes'], is_known: true },
        async (page) => {
            await operation_wait('POST /pin/');
            await page.press(pin('Skiing'));
            await pins_are(page, ['Recipes']);
            release();
            await page.wait_for(`localStorage.pinned_lili_ids_account === '${JSON.stringify(ids_of(['Recipes']))}'`);
            assert.deepEqual(pins_account(), ['Recipes']);
            assert.deepEqual(await pins_local(page), []);
            await pins_are(page, ['Recipes']);
        },
        () => (release = popup.api.hold('POST /pin/'))
    );
});

// Production can still have the API without pins when the store has the new extension.
test('an API without pins', () =>
    run({ account: null, local: ['Skiing'] }, async (page) => {
        await pins_are(page, ['Skiing']);
        await page.press(pin('Recipes'));
        await pins_are(page, ['Skiing', 'Recipes']);
        await page.press(pin('Skiing'));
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
