import { pinned_extension_page } from '$lib/stores.svelte';
import { goto } from '$app/navigation';

export const reset_to_home = () => {
    pinned_extension_page.value = null;
    goto('/');
};
