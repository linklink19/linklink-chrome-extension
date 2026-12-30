// `just package --upload-to-store` calls this two times: `check` before the build, then `upload` with the ZIP file.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import {
    item_check,
    item_upload,
    item_url,
    type Manifest,
    permissions_text,
    type Store,
    StoreError
} from './store_upload.ts';

const API_URL = 'https://chromewebstore.googleapis.com';
const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const MANIFEST_PATH = 'static/manifest.json';

const run = (command: string, ...values: string[]) => execFileSync(command, values, { encoding: 'utf8' }).trim();

function git_check() {
    if (run('git', 'status', '--porcelain') !== '') throw new StoreError('There are changes without a commit.');
    run('git', 'fetch', '--quiet', 'origin', 'main');
    if (run('git', 'rev-parse', 'HEAD') !== run('git', 'rev-parse', 'FETCH_HEAD')) {
        throw new StoreError('This is not the last commit of main on GitHub. The store gets only that one.');
    }
}

function store_get(): Store {
    if (existsSync('.env')) process.loadEnvFile('.env');
    const { STORE_PUBLISHER_ID: publisher_id, STORE_SERVICE_ACCOUNT: service_account } = process.env;
    if (!publisher_id || !service_account) {
        throw new StoreError('Set STORE_PUBLISHER_ID and STORE_SERVICE_ACCOUNT in .env. See docs/browsers.md.');
    }
    try {
        // Google gives a token for one hour, so there is no key on this computer.
        const token = run(
            'gcloud',
            'auth',
            'print-access-token',
            `--impersonate-service-account=${service_account}`,
            `--scopes=${SCOPE}`
        );
        return { api_url: API_URL, publisher_id, token };
    } catch (cause) {
        // `gcloud` wrote the reason to the terminal already.
        throw new StoreError('No access to the store. See "Chrome Web Store" in docs/browsers.md.', { cause });
    }
}

/** The manifest of the commit that set this version, or `null`. The commits after it are already for the next version. */
function manifest_of_version(version: string | null): Manifest | null {
    let manifest_found: Manifest | null = null;
    // The last commit comes first.
    for (const commit of run('git', 'log', '--format=%H', '--', MANIFEST_PATH).split('\n')) {
        const text = run('git', 'show', `${commit}:${MANIFEST_PATH}`);
        // The first manifests, from May 2024, have comments, so they are no JSON.
        if (/^\s*\/\//m.test(text)) break;
        const manifest: Manifest = JSON.parse(text);
        if (manifest.version === version) manifest_found = manifest;
        else if (manifest_found !== null) break;
    }
    return manifest_found;
}

async function upload(zip_path: string, screenshots_path: string) {
    const manifest: Manifest = JSON.parse(run('unzip', '-p', zip_path, 'manifest.json'));
    if (manifest.name !== 'LinkLink') throw new StoreError(`This is a build of "${manifest.name}", not of LinkLink.`);
    git_check();
    const store = store_get();
    const version_before = await item_check(store, manifest.version);
    await item_upload(store, zip_path);
    console.log(`
Version ${manifest.version} is in the store as a draft. The users have ${version_before ?? 'no version'}.
${permissions_text(manifest, manifest_of_version(version_before))}
Screenshots: ${resolve(screenshots_path)}

Now in the dashboard: ${item_url(store)}
1. If the screenshots changed, upload the new ones under "Store listing".
2. Click "Submit for review".`);
}

async function check() {
    git_check();
    await item_check(store_get(), JSON.parse(run('git', 'show', `HEAD:${MANIFEST_PATH}`)).version);
}

const [task, zip_path, screenshots_path] = process.argv.slice(2);
try {
    if (task === 'check') await check();
    else if (task === 'upload' && screenshots_path) await upload(zip_path, screenshots_path);
    else
        throw new StoreError(
            'Use: node store/main.ts check, or: node store/main.ts upload <ZIP file> <folder of the screenshots>'
        );
} catch (error) {
    if (!(error instanceof StoreError)) throw error;
    console.error(error.message);
    process.exitCode = 1;
}
