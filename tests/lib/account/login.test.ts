import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { Login, LoginEndedError } from '../../../src/lib/account/login.ts';

class StatusError extends Error {
    status: number;
    constructor(status: number) {
        super();
        this.status = status;
    }
}

let is_token_valid: boolean;
let can_renew: boolean;
let n_renewals: number;
let n_sent: number;
let login: Login<string>;

beforeEach(() => {
    is_token_valid = false;
    can_renew = true;
    n_renewals = 0;
    n_sent = 0;
    login = new Login<string>(
        async () => (is_token_valid ? 'account' : null),
        async () => {
            n_renewals += 1;
            is_token_valid = can_renew;
        }
    );
});

/** Like the API: refuses without a valid token. */
const send = (status: number) => async () => {
    n_sent += 1;
    if (!is_token_valid) throw new StatusError(status);
    return 'answer';
};

test('a request waits for the check that runs', async () => {
    login.load();
    assert.equal(await login.request(send(401)), 'answer');
    assert.deepEqual([n_sent, n_renewals], [1, 1]);
});

// 404: the API says that a private list does not exist.
for (const status of [401, 404]) {
    test(`an old token and a ${status}`, async () => {
        assert.equal(await login.request(send(status)), 'answer');
        assert.deepEqual([n_sent, n_renewals], [2, 1]);
    });
}

test('requests at the same time share one renewal', async () => {
    const answers = await Promise.all([401, 404, 401].map((status) => login.request(send(status))));
    assert.deepEqual(answers, ['answer', 'answer', 'answer']);
    assert.equal(n_renewals, 1);
});

test('the login ended', async () => {
    can_renew = false;
    const accounts: (string | null)[] = [];
    login.onload = (account) => accounts.push(account);
    await assert.rejects(login.request(send(401)), LoginEndedError);
    assert.deepEqual([n_sent, n_renewals, accounts], [1, 1, [null]]);
});

test('no endless loop if the API always refuses', async () => {
    const refuse = async () => {
        n_sent += 1;
        throw new StatusError(401);
    };
    await assert.rejects(login.request(refuse), StatusError);
    assert.deepEqual([n_sent, n_renewals], [2, 1]);
});

test('a different error with a valid login', async () => {
    is_token_valid = true;
    for (const status of [404, 403, 500, undefined]) {
        n_sent = 0;
        const error = status ? new StatusError(status) : new Error('offline');
        const fail = async () => {
            n_sent += 1;
            throw error;
        };
        await assert.rejects(login.request(fail), error);
        assert.equal(n_sent, 1);
    }
    assert.equal(n_renewals, 0);
});
