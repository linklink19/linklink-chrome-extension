/** The login ended, so no request can work until the user logs in again. */
export class LoginEndedError extends Error {}

/**
 * 404 too: without a valid token, the API says that a private list does not exist. In these cases the API did nothing,
 * so it is safe to send the request again.
 */
const STATUSES_WITHOUT_LOGIN = [401, 403, 404];

/** Keeps the login valid for all requests. Requests at the same time share one check and one renewal. */
export class Login<Account> {
    #check: () => Promise<Account | null>;
    #renew: () => Promise<void>;
    #running: Promise<Account | null> | null = null;
    #n_renewals = 0;
    /** Gets each result of a check. */
    onload: (account: Account | null) => void = () => {};

    /** `check` gives null if the token is too old or missing. */
    constructor(check: () => Promise<Account | null>, renew: () => Promise<void>) {
        this.#check = check;
        this.#renew = renew;
    }

    /** Gets the account, with new tokens if the old ones are too old. Null: not logged in. */
    load(): Promise<Account | null> {
        this.#running ??= this.#load().finally(() => (this.#running = null));
        return this.#running;
    }

    async #load(): Promise<Account | null> {
        let account = await this.#check();
        if (account === null) {
            await this.#renew();
            account = await this.#check();
            this.#n_renewals += 1;
        }
        this.onload(account);
        return account;
    }

    /** Waits for a check that runs. If the token was too old, sends the request one more time with a new one. */
    async request<T>(send: () => Promise<T>): Promise<T> {
        // If the check fails, the request can still work, or it says why not.
        const is_ended = (await this.#running?.catch(() => undefined)) === null;
        if (is_ended) throw new LoginEndedError();
        const n_renewals_before = this.#n_renewals;
        try {
            return await send();
        } catch (error) {
            const { status } = error as { status?: number };
            if (status === undefined || !STATUSES_WITHOUT_LOGIN.includes(status)) throw error;
            if ((await this.load()) === null) throw new LoginEndedError();
            // The login was valid the whole time, so the answer has a different reason.
            if (status !== 401 && this.#n_renewals === n_renewals_before) throw error;
            return await send();
        }
    }
}
