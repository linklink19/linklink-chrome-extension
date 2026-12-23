import type { PageLoad } from './$types';
import { pinned_extension_page } from '$lib/stores.svelte';
import { goto } from '$app/navigation';

export const load: PageLoad = () => {
    if (pinned_extension_page.value !== null) {
        goto(pinned_extension_page.value);
    }
    return {};
};
