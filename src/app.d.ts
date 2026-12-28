// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
// and what to do when importing types
declare namespace App {
    // interface Locals {}
    // interface PageData {}
    // interface Error {}
    // interface Platform {}
}

// `vite.config.ts` replaces these in each build, also in the service worker.
declare const __BROWSER_NAME__: 'chrome' | 'firefox' | 'safari';
declare const __API_URL__: string;
declare const __WEBSITE_URL__: string;

declare namespace chrome.commands {
    /** Only in Firefox. */
    function openShortcutSettings(): Promise<void>;
}
