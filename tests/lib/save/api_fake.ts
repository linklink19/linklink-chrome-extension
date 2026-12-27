// A fake of the API for the popup. It keeps the data in memory.
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Link, ListTarget } from '../../../src/lib/api/openapi';

interface List {
    id: string;
    name: string;
    links: Link[];
}

export interface Scenario {
    /** The names of the lists. */
    lists: string[];
    /** The addresses in the inbox. */
    inbox: string[];
    /** The lists that have this address already, for example the page of the popup. */
    earlier?: { url: string; lists: string[] };
    /** The name of the list that LinkLink suggests for each new link. */
    suggestion?: string;
}

const PINS_COUNT_MAX = 100;

class Refusal {
    status: number;
    detail: string;
    constructor(status: number, detail: string) {
        this.status = status;
        this.detail = detail;
    }
}

const ACCOUNT = {
    categorisation_credits: 0,
    email: 'fake@example.com',
    name: 'Alex Hill',
    purchased_early_bird: false,
    username: 'alex'
};

const link_new = (list_id: string, url: string, name = url): Link => ({
    id: randomUUID(),
    lili_id: list_id,
    order_in_list: 0,
    url,
    name,
    description: ''
});

function list_new(name: string, urls: string[] = []): List {
    const id = randomUUID();
    return { id, name, links: urls.map((url) => link_new(id, url)) };
}

const path_is_pin = (operation: string) => operation.split(' ')[1].startsWith('/pin/');

export class ApiFake {
    /** The operations that fail, for example `POST /link/move`. */
    failures = new Set<string>();
    inbox = list_new('Inbox');
    lists: List[] = [];
    suggestion?: string;
    is_logged_in = true;
    /** The name of a list of someone else that the user can only read. The API gives it only as a pin. */
    list_foreign: string | null = null;
    /** The pinned lists of the account. Null: an API without pins. */
    pinned_ids: string[] | null = [];
    /** All operations since the start of the scenario. */
    operations: string[] = [];
    #waits = new Map<string, Promise<void>>();
    #server: Server;

    constructor() {
        this.#server = createServer(async (request, response) => {
            response.setHeader('Access-Control-Allow-Origin', request.headers.origin ?? '*');
            response.setHeader('Access-Control-Allow-Credentials', 'true');
            response.setHeader('Access-Control-Allow-Headers', 'content-type');
            response.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE');
            if (request.method === 'OPTIONS') {
                response.writeHead(204).end();
                return;
            }
            let body = '';
            for await (const chunk of request) body += chunk;
            const { pathname: path, searchParams } = new URL(request.url!, 'http://localhost');
            const operation = `${request.method} ${path}`;
            this.operations.push(operation);
            await this.#waits.get(operation);
            const answer = this.failures.has(operation)
                ? undefined
                : this.#answer(operation, body === '' ? null : JSON.parse(body), searchParams);
            response.setHeader('Content-Type', 'application/json');
            if (answer instanceof Refusal) {
                response.writeHead(answer.status).end(JSON.stringify({ detail: answer.detail }));
                return;
            }
            response.writeHead(answer === undefined ? 500 : 200).end(JSON.stringify(answer ?? null));
        });
    }

    async start(): Promise<string> {
        this.#server.listen(0, '127.0.0.1');
        await once(this.#server, 'listening');
        return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
    }

    stop() {
        this.#server.close();
        this.#server.closeAllConnections();
    }

    scenario_set({ lists, inbox, suggestion, earlier }: Scenario) {
        this.failures.clear();
        this.#waits.clear();
        this.operations = [];
        this.is_logged_in = true;
        this.list_foreign = null;
        this.pinned_ids = [];
        this.inbox = list_new('Inbox', inbox);
        // Each list has a different number of links.
        this.lists = lists.map((name, index) =>
            list_new(
                name,
                Array.from({ length: (index % 4) + 1 }, (_, number) => `https://example.com/${number}`)
            )
        );
        for (const list of this.lists.filter(({ name }) => earlier?.lists.includes(name)))
            list.links.unshift({ ...link_new(list.id, earlier!.url), description: `From ${list.name}` });
        this.suggestion = suggestion;
    }

    /** The requests of this operation get no answer until the function that this gives runs. */
    hold(operation: string): () => void {
        const { promise, resolve } = Promise.withResolvers<void>();
        this.#waits.set(operation, promise);
        return () => {
            this.#waits.delete(operation);
            resolve();
        };
    }

    /** The names of the lists with this address. */
    places(url: string): string[] {
        return this.#all.filter(({ links }) => links.some((link) => link.url === url)).map(({ name }) => name);
    }

    get #all(): List[] {
        return [this.inbox, ...this.lists];
    }

    /** The list as the API gives it. */
    output = (list: List) => ({
        ...list,
        n_links: list.links.length,
        permissions:
            list.name === this.list_foreign ? ['view'] : ['owner', 'admin', 'edit_permissions', 'edit', 'view'],
        public_access: false,
        ...(this.pinned_ids && { pinned: this.pinned_ids.includes(list.id) })
    });

    #target = ({ id, name }: List): ListTarget => ({ id, name, is_inbox: id === this.inbox.id });

    /** Undefined is an error of the server. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- The bodies come from the client of the extension.
    #answer(operation: string, body: any, query: URLSearchParams): unknown {
        if (!this.is_logged_in) return new Refusal(401, 'Could not validate credentials');
        if (operation === 'GET /auth/check_auth') return ACCOUNT;
        if (operation === 'GET /inbox') return this.output(this.inbox);
        if (path_is_pin(operation)) return this.#answer_pin(operation, body);
        if (operation === 'GET /inbox/targets')
            return this.lists
                .filter(({ name }) => name !== this.list_foreign)
                .map(({ id, name, links }) => ({ id, name, n_links: links.length }));

        if (operation === 'POST /inbox/links') {
            const known = this.inbox.links.find(({ url }) => url === body.url);
            const link = known ?? link_new(this.inbox.id, body.url, body.name);
            if (!known) this.inbox.links.unshift(link);
            const list = this.lists.find(({ name }) => name === this.suggestion);
            const suggestion = list && !known ? { lili_id: list.id, list_name: list.name } : null;
            return { link, link_is_new: !known, list: this.#target(this.inbox), suggestion };
        }
        if (operation === 'GET /lili/') {
            const offset = Number(query.get('offset'));
            return this.lists
                .filter(({ name }) => name !== this.list_foreign)
                .slice(offset, offset + Number(query.get('limit')))
                .map(this.output);
        }
        if (operation === 'POST /lili/') {
            const list = list_new(body.name);
            list.links = body.links.map((link: Link) => ({ ...link, id: randomUUID(), lili_id: list.id }));
            this.lists.unshift(list);
            return this.output(list);
        }
        if (operation === 'POST /link/') {
            const list = this.#all.find(({ id }) => id === query.get('lili_id'));
            const links = body.map((link: Link) => ({ ...link, id: randomUUID(), lili_id: list?.id }));
            list?.links.unshift(...links);
            return list && links;
        }
        if (operation === 'POST /link/move') {
            const links = this.#links_take(body.link_ids);
            const list_is_new = body.list_name !== undefined;
            if (list_is_new) this.lists.unshift(list_new(body.list_name));
            const list = list_is_new ? this.lists[0] : this.#all.find(({ id }) => id === body.lili_id);
            if (!list) return undefined;
            list.links.unshift(...links.map((link) => ({ ...link, lili_id: list.id })));
            return { links, list: this.#target(list), list_is_new };
        }
        if (operation === 'DELETE /link/') return this.#links_take(body).map(({ id }) => id);

        const id = /^\w+ \/lili\/([0-9a-f-]{36})$/.exec(operation)?.[1];
        const list = this.#all.find((list) => list.id === id);
        if (operation.startsWith('DELETE ')) this.lists = this.lists.filter((other) => other !== list);
        return list && this.output(list);
    }

    #answer_pin(operation: string, body: { lili_ids: string[] } | null): unknown {
        if (this.pinned_ids === null) return new Refusal(404, 'Not Found');
        const id_removed = /^DELETE \/pin\/(.+)$/.exec(operation)?.[1];
        if (id_removed) return (this.pinned_ids = this.pinned_ids.filter((id) => id !== id_removed));
        if (operation === 'POST /pin/') {
            const ids_known = body!.lili_ids.filter((id) => this.lists.some((list) => list.id === id));
            const ids = [...new Set([...this.pinned_ids, ...ids_known])];
            if (ids.length > PINS_COUNT_MAX || body!.lili_ids.length > PINS_COUNT_MAX)
                return new Refusal(400, 'You can pin up to 100 lists. Take some pins off, then try again.');
            return (this.pinned_ids = ids);
        }
        return this.pinned_ids.flatMap((id) => this.lists.filter((list) => list.id === id)).map(this.output);
    }

    #links_take(ids: string[]): Link[] {
        const links = this.#all.flatMap(({ links }) => links.filter(({ id }) => ids.includes(id)));
        for (const list of this.#all) list.links = list.links.filter(({ id }) => !ids.includes(id));
        return links;
    }
}
