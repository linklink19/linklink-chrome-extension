import { LiliService, type LiliOutput, type Link, LinkService } from '$lib/api/openapi';
import { with_time_limit } from '$lib/api_request';
import type { Page } from '$lib/save/page';
import { inbox_get } from '$lib/save/inbox_api';
import { inbox_store, user_lilis } from '$lib/stores.svelte';
import { zero_uuid } from '$lib/uuid';

/** The API gives no more lists than this at a time. */
export const LISTS_MAX = 100;

export async function lists_refresh() {
    await Promise.all([
        inbox_get().then((inbox) => (inbox_store.value = inbox)),
        with_time_limit(
            LiliService.liliGet({ includePrivate: true, includeNonUserPublic: false, limit: LISTS_MAX })
        ).then((lists) => (user_lilis.value = lists))
    ]);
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
    with_time_limit(LinkService.linkPost({ liliId: lili_id, requestBody: pages.map(link_of_page) }));

export const list_make = (name: string, pages: Page[]): Promise<LiliOutput> =>
    with_time_limit(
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
