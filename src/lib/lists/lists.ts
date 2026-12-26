import { LiliService, type LiliOutput, type Link, LinkService } from '$lib/api/openapi';
import { api_request } from '$lib/api_request';
import type { Page } from '$lib/save/page';
import { inbox_get } from '$lib/save/inbox_api';
import { inbox_store, user_lilis } from '$lib/stores.svelte';
import { zero_uuid } from '$lib/uuid';
import { account_has_pins, pins_read } from './pins.svelte';

/** The API gives no more lists than this at a time. */
export const LISTS_MAX = 100;

/** Gets the inbox, the lists of the user and the pinned lists. True if the user has more lists than the API gave. */
export async function lists_refresh(): Promise<boolean> {
    const [inbox, lists] = await Promise.all([
        inbox_get(),
        api_request(() => LiliService.liliGet({ includePrivate: true, includeNonUserPublic: false, limit: LISTS_MAX }))
    ]);
    inbox_store.value = inbox;
    let pinned: LiliOutput[] = [];
    try {
        if (account_has_pins()) pinned = await pins_read();
    } finally {
        // A pinned list can belong to someone else, or be one that the limit left out.
        const ids = lists.map(({ id }) => id);
        user_lilis.value = [...lists, ...pinned.filter(({ id }) => !ids.includes(id))];
    }
    return lists.length >= LISTS_MAX;
}

/** The API sets the real ids. */
const link_of_page = (page: Page, index: number): Link => ({
    id: zero_uuid,
    lili_id: zero_uuid,
    order_in_list: index,
    url: page.url,
    name: page.name ?? '',
    description: ''
});

export const pages_add = (lili_id: string, pages: Page[]): Promise<Link[]> =>
    api_request(() => LinkService.linkPost({ liliId: lili_id, requestBody: pages.map(link_of_page) }));

export const list_make = (name: string, pages: Page[]): Promise<LiliOutput> =>
    api_request(() =>
        LiliService.liliPost({
            requestBody: {
                id: zero_uuid,
                name,
                description: '',
                links: pages.map(link_of_page),
                public_access: false,
                unlisted: false
            }
        })
    );

export const list_has_page = (list: LiliOutput, page: Page) => list.links.some(({ url }) => url === page.url);
