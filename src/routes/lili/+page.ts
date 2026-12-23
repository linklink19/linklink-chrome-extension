import { browser } from '$app/environment';
import { user_lilis } from '$lib/stores.svelte';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ url }) => {
    // The build prerenders the page, and SvelteKit does not allow `searchParams` there.
    if (!browser) return { lili: undefined };

    const id = url.searchParams.get('id');
    return { lili: user_lilis.value.find((lili) => lili.id === id) };
};
