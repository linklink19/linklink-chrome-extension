// Uploads a ZIP file to the Chrome Web Store as a draft. The user sends it to the review in the dashboard.
import { readFile } from 'node:fs/promises';

const EXTENSION_ID = 'kldjelmafkhaafdbjmhohpjadaohljpj';
export const DASHBOARD_URL = 'https://chrome.google.com/webstore/devconsole';

const REQUEST_MS_MAX = 60_000;
const UPLOAD_POLLS_COUNT_MAX = 60;
const UPLOAD_POLL_MS = 5_000;
/** In these states, a version is already on its way to the users. */
const STATES_OPEN = ['PENDING_REVIEW', 'STAGED'];

export class StoreError extends Error {}

export interface Store {
    api_url: string;
    publisher_id: string;
    token: string;
}

interface ItemRevision {
    state?: string;
    distributionChannels?: { crxVersion?: string }[];
}

interface ItemStatus {
    publishedItemRevisionStatus?: ItemRevision;
    submittedItemRevisionStatus?: ItemRevision;
    lastAsyncUploadState?: string;
}

export interface Manifest {
    name: string;
    version: string;
    permissions?: string[];
    optional_permissions?: string[];
    host_permissions?: string[];
}

async function store_request<Answer>({ api_url, publisher_id, token }: Store, path: string, init: RequestInit = {}) {
    const [prefix, method] = path.split(':');
    const response = await fetch(`${api_url}${prefix}/v2/publishers/${publisher_id}/items/${EXTENSION_ID}:${method}`, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(REQUEST_MS_MAX)
    });
    const text = await response.text();
    if (!response.ok) throw new StoreError(`The store answered ${response.status}: ${error_message(text)}`);
    return JSON.parse(text) as Answer;
}

function error_message(text: string): string {
    try {
        return JSON.parse(text).error.message ?? text;
    } catch {
        return text;
    }
}

const status_get = (store: Store) => store_request<ItemStatus>(store, ':fetchStatus');

/** A version has up to 4 numbers. */
export function version_is_higher(version: string, version_other: string): boolean {
    const [numbers, numbers_other] = [version, version_other].map((text) => text.split('.').map(Number));
    for (let index = 0; index < 4; index++) {
        const difference = (numbers[index] ?? 0) - (numbers_other[index] ?? 0);
        if (difference !== 0) return difference > 0;
    }
    return false;
}

const versions_of = (revision?: ItemRevision) =>
    (revision?.distributionChannels ?? []).flatMap(({ crxVersion }) => (crxVersion ? [crxVersion] : []));

/** Fails if the store cannot take this version now. Gives the version that the users have, or `null`. */
export async function item_check(store: Store, version: string): Promise<string | null> {
    const { publishedItemRevisionStatus: published, submittedItemRevisionStatus: submitted } = await status_get(store);
    if (submitted?.state && STATES_OPEN.includes(submitted.state)) {
        const state = submitted.state === 'STAGED' ? 'waits for its publication' : 'is in review';
        throw new StoreError(
            `Version ${versions_of(submitted).join(', ')} ${state}. Wait, or cancel it in the dashboard: ${DASHBOARD_URL}`
        );
    }
    const versions = versions_of(published);
    const version_old = versions.find((version_store) => !version_is_higher(version, version_store));
    if (version_old !== undefined) {
        throw new StoreError(
            `The store has version ${version_old}, and this is ${version}. Set a higher one in static/manifest.json.`
        );
    }
    return versions[0] ?? null;
}

const permissions_of = ({ permissions = [], optional_permissions = [], host_permissions = [] }: Manifest) => [
    ...permissions,
    ...optional_permissions.map((name) => `${name} (optional)`),
    ...host_permissions
];

/** The permissions that are new or gone. Without the manifest from before, all of them. */
export function permissions_text(manifest: Manifest, manifest_before: Manifest | null): string {
    const names = permissions_of(manifest);
    if (manifest_before === null) return `Permissions: ${names.join(', ')}`;
    const names_before = permissions_of(manifest_before);
    const changes = [
        ...names.filter((name) => !names_before.includes(name)).map((name) => `new: ${name}`),
        ...names_before.filter((name) => !names.includes(name)).map((name) => `gone: ${name}`)
    ];
    return `Changed permissions: ${changes.length > 0 ? changes.join(', ') : 'none'}`;
}

/** The file becomes a draft in the dashboard. Nothing goes to the review. */
export async function item_upload(store: Store, zip_path: string, poll_ms = UPLOAD_POLL_MS): Promise<void> {
    const upload = await store_request<{ uploadState?: string }>(store, '/upload:upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/zip' },
        body: await readFile(zip_path)
    });
    let state = upload.uploadState;
    for (let count = 0; state?.endsWith('IN_PROGRESS') && count < UPLOAD_POLLS_COUNT_MAX; count++) {
        await new Promise((resolve) => setTimeout(resolve, poll_ms));
        state = (await status_get(store)).lastAsyncUploadState;
    }
    if (state !== 'SUCCEEDED') throw new StoreError(`The upload did not work (${state}). Look at ${DASHBOARD_URL}`);
}

/** The page of the extension in the dashboard. */
export const item_url = ({ publisher_id }: Store) => `${DASHBOARD_URL}/${publisher_id}/${EXTENSION_ID}/edit`;
