import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import {
    item_check,
    item_upload,
    type Manifest,
    permissions_text,
    type Store,
    version_is_higher
} from '../../store/store_upload.ts';

const ITEM = '/v2/publishers/publisher/items/kldjelmafkhaafdbjmhohpjadaohljpj';
const ZIP = Buffer.from('a ZIP file');

let server: Server;
let store: Store;
let folder: string;
let zip_path: string;
/** The answers of the fake store for each request, the last one again and again. */
let answers: Record<string, { status?: number; body: unknown }[]>;
let requests: { path: string; token?: string; body: Buffer }[];

before(async () => {
    folder = await mkdtemp(join(tmpdir(), 'store-'));
    zip_path = join(folder, 'extension.zip');
    await writeFile(zip_path, ZIP);
    server = createServer(async (request, response) => {
        const parts = await Array.fromAsync(request as AsyncIterable<Buffer>);
        const path = `${request.method} ${request.url}`;
        requests.push({ path, token: request.headers.authorization, body: Buffer.concat(parts) });
        const list = answers[path] ?? [{ status: 404, body: { error: { message: 'Unknown path' } } }];
        const { status = 200, body } = list.length > 1 ? list.shift()! : list[0];
        response.writeHead(status).end(JSON.stringify(body));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const api_url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    store = { api_url, publisher_id: 'publisher', token: 'secret-token' };
});

after(async () => {
    server.close();
    await rm(folder, { recursive: true });
});

beforeEach(() => {
    requests = [];
    answers = {
        [`GET ${ITEM}:fetchStatus`]: [{ body: { publishedItemRevisionStatus: revision('PUBLISHED', '0.3.5') } }],
        [`POST /upload${ITEM}:upload`]: [{ body: { uploadState: 'SUCCEEDED' } }]
    };
});

const revision = (state: string, version: string) => ({ state, distributionChannels: [{ crxVersion: version }] });
const paths = () => requests.map(({ path }) => path.split(':')[1]);

// Text order would put 0.3.10 before 0.3.9.
test('versions compare as numbers', () => {
    assert.equal(version_is_higher('0.3.10', '0.3.9'), true);
    assert.equal(version_is_higher('0.4', '0.3.9'), true);
    assert.equal(version_is_higher('0.3.5', '0.3.5'), false);
    assert.equal(version_is_higher('0.3', '0.3.0'), false);
    assert.equal(version_is_higher('0.3.4', '0.3.5'), false);
});

test('a higher version is accepted, the same and a lower one are not', async () => {
    assert.equal(await item_check(store, '0.3.6'), '0.3.5');
    await assert.rejects(item_check(store, '0.3.5'), /The store has version 0\.3\.5/);
    await assert.rejects(item_check(store, '0.3.4'), /Set a higher one/);
});

// A second submission would take the place of the one that waits.
test('a version that waits for its review or its publication stops the next one', async () => {
    const submitted = (state: string) => [{ body: { submittedItemRevisionStatus: revision(state, '0.3.6') } }];
    answers[`GET ${ITEM}:fetchStatus`] = submitted('PENDING_REVIEW');
    await assert.rejects(item_check(store, '0.3.7'), /0\.3\.6 is in review/);
    answers[`GET ${ITEM}:fetchStatus`] = submitted('STAGED');
    await assert.rejects(item_check(store, '0.3.7'), /0\.3\.6 waits for its publication/);
    answers[`GET ${ITEM}:fetchStatus`] = submitted('REJECTED');
    assert.equal(await item_check(store, '0.3.7'), null);
});

// The user sends it to the review in the dashboard.
test('the store gets the file, and no order to publish it', async () => {
    await item_upload(store, zip_path);
    assert.deepEqual(paths(), ['upload']);
    assert.deepEqual(requests[0].body, ZIP);
    assert.equal(requests[0].token, 'Bearer secret-token');
});

test('the end of a slow upload comes from the state of the item', async () => {
    answers[`POST /upload${ITEM}:upload`] = [{ body: { uploadState: 'IN_PROGRESS' } }];
    answers[`GET ${ITEM}:fetchStatus`] = [
        { body: { lastAsyncUploadState: 'IN_PROGRESS' } },
        { body: { lastAsyncUploadState: 'SUCCEEDED' } }
    ];
    await item_upload(store, zip_path, 1);
    assert.deepEqual(paths(), ['upload', 'fetchStatus', 'fetchStatus']);
});

test('a refused upload is an error', async () => {
    answers[`POST /upload${ITEM}:upload`] = [{ body: { uploadState: 'FAILED' } }];
    await assert.rejects(item_upload(store, zip_path), /did not work \(FAILED\)/);
    answers[`POST /upload${ITEM}:upload`] = [{ status: 400, body: { error: { message: 'Bad package' } } }];
    await assert.rejects(item_upload(store, zip_path), /400: Bad package/);
});

test('changed permissions', () => {
    const manifest: Manifest = { name: 'LinkLink', version: '2', permissions: ['tabs'] };
    const manifest_next = { ...manifest, permissions: ['storage'], optional_permissions: ['bookmarks'] };
    const expected = 'Changed permissions: new: storage, new: bookmarks (optional), gone: tabs';
    assert.equal(permissions_text(manifest_next, manifest), expected);
    assert.equal(permissions_text(manifest, manifest), 'Changed permissions: none');
    assert.equal(permissions_text(manifest, null), 'Permissions: tabs');
});
