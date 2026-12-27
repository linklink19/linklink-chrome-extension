import { api_configure } from '$lib/api_configure';
import { lili_id_open } from '$lib/stores.svelte';

api_configure();

// Older versions of the extension kept these.
const KEYS_OLD = ['pinned_extension_page', 'current_lili', 'extension_client_settings', 'user_lilis'];
for (const key of KEYS_OLD) localStorage.removeItem(key);

// A new version replaced the files while the popup was open, so a view is not there any more. Without the last list, the
// new start cannot fail at the same view again.
window.addEventListener('vite:preloadError', () => {
    lili_id_open.value = null;
    location.replace('/index.html');
});
