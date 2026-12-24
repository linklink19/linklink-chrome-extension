import { browser } from '$app/environment';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ url }) => {
    // The build prerenders the page, and SvelteKit does not allow `searchParams` there.
    return { lili_id: browser ? (url.searchParams.get('id') ?? '') : '' };
};
