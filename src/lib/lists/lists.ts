import { LiliService, type LiliOutput, type Link, LinkService } from '$lib/api/openapi';
import { api_request } from '$lib/api_request';
import type { Page } from '$lib/save/page';
import { zero_uuid } from '$lib/uuid';

/** The API sets the real ids. A link is a page too, and it keeps its description. */
export const link_of_page = (page: Page | Link, index = 0): Link => ({
    id: zero_uuid,
    lili_id: zero_uuid,
    order_in_list: index,
    url: page.url,
    name: page.name ?? '',
    description: 'description' in page ? page.description : ''
});

export const pages_add = (lili_id: string, pages: (Page | Link)[]): Promise<Link[]> =>
    api_request(() => LinkService.linkPost({ liliId: lili_id, requestBody: pages.map(link_of_page) }));

export const list_make = (name: string, pages: (Page | Link)[]): Promise<LiliOutput> =>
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
