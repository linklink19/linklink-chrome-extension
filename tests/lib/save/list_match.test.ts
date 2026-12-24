import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lists_match, name_is_same } from '../../../src/lib/save/list_match.ts';

const lists = ['Reading list', 'Programming languages', 'Rust tools', 'Trust', 'Café crème'].map((name) => ({ name }));
const names = (query: string) => lists_match(lists, query).map(({ name }) => name);

// An empty field shows all lists in the order of the API.
test('empty query', () => {
    assert.deepEqual(
        names('  '),
        lists.map(({ name }) => name)
    );
});

// The start of a name is a better match than the middle of a word.
test('order of matches', () => {
    assert.deepEqual(names('rust').slice(0, 2), ['Rust tools', 'Trust']);
});

// The user can leave out characters and does not need capital letters or accents.
test('fuzzy query', () => {
    assert.equal(names('prlang')[0], 'Programming languages');
    assert.equal(names('LANG')[0], 'Programming languages');
    assert.equal(names('cafe creme')[0], 'Café crème');
});

// Characters that are not there, or are in a different order, are no match.
test('no match', () => {
    assert.deepEqual(names('xyz'), []);
    assert.deepEqual(names('slootr'), []);
});

// The picker offers no new list with a name that the user already has.
test('same name', () => {
    assert.equal(name_is_same('rust TOOLS ', 'Rust tools'), true);
    assert.equal(name_is_same('Rust', 'Rust tools'), false);
});
