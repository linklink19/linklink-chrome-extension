// A fake of the API for the save view. It keeps the data in memory.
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
    /** The name of the list that LinkLink suggests for each new link. */
    suggestion?: string;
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

export class ApiFake {
    /** The operations that fail, for example `POST /link/move`. */
    failures = new Set<string>();
    inbox = list_new('Inbox');
    lists: List[] = [];
    suggestion?: string;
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
            const path = new URL(request.url!, 'http://localhost').pathname;
            const operation = `${request.method} ${path}`;
            const answer = this.failures.has(operation)
                ? undefined
                : this.#answer(operation, body === '' ? null : JSON.parse(body));
            response.setHeader('Content-Type', 'application/json');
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

    scenario_set({ lists, inbox, suggestion }: Scenario) {
        this.failures.clear();
        this.inbox = list_new('Inbox', inbox);
        // Each list has a different number of links.
        this.lists = lists.map((name, index) =>
            list_new(
                name,
                Array.from({ length: (index % 4) + 1 }, (_, number) => `https://example.com/${number}`)
            )
        );
        this.suggestion = suggestion;
    }

    /** The names of the lists with this address. */
    places(url: string): string[] {
        return this.#all.filter(({ links }) => links.some((link) => link.url === url)).map(({ name }) => name);
    }

    get #all(): List[] {
        return [this.inbox, ...this.lists];
    }

    #target = ({ id, name }: List): ListTarget => ({ id, name, is_inbox: id === this.inbox.id });

    /** Undefined is an error of the server. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- The bodies come from the client of the extension.
    #answer(operation: string, body: any): unknown {
        if (operation === 'GET /auth/check_auth') return ACCOUNT;
        if (operation === 'GET /inbox') return this.inbox;
        if (operation === 'GET /inbox/targets')
            return this.lists.map(({ id, name, links }) => ({ id, name, n_links: links.length }));

        if (operation === 'POST /inbox/links') {
            const known = this.inbox.links.find(({ url }) => url === body.url);
            const link = known ?? link_new(this.inbox.id, body.url, body.name);
            if (!known) this.inbox.links.unshift(link);
            const list = this.lists.find(({ name }) => name === this.suggestion);
            const suggestion = list && !known ? { lili_id: list.id, list_name: list.name } : null;
            return { link, link_is_new: !known, list: this.#target(this.inbox), suggestion };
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
        return list;
    }

    #links_take(ids: string[]): Link[] {
        const links = this.#all.flatMap(({ links }) => links.filter(({ id }) => ids.includes(id)));
        for (const list of this.#all) list.links = list.links.filter(({ id }) => !ids.includes(id));
        return links;
    }
}
