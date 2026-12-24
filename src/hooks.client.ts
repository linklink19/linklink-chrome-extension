import { api_configure } from '$lib/api_configure';

api_configure();

// Older versions of the extension kept these. The popup now always opens with the current page.
for (const key of ['pinned_extension_page', 'current_lili', 'extension_client_settings']) localStorage.removeItem(key);
