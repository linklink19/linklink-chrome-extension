import { current_tabs, user_lilis } from '$lib/stores.svelte';
import { type LiliOutput, LiliService, type Link, LinkService } from '$lib/api/openapi';
import { zero_uuid } from '$lib/uuid';

export const refresh_user_lilis = async () => {
    user_lilis.value = await LiliService.liliGet({
        includePrivate: true,
        includeNonUserPublic: false,
        limit: 100
    });
    console.log('refreshed user lilis');
};

export async function add_link_to_lili(links: Link[], lili: LiliOutput) {
    try {
        const new_links = await LinkService.linkPost({
            liliId: lili.id,
            requestBody: links
        });
        lili.links = [...new_links, ...lili.links]; // technically order is broken here.
        lili.n_links = lili.links.length;
        // on_update(); // TODO: implement this globally somehow
    } catch {
        alert('Error saving link');
    }
    await refresh_user_lilis();
}

export const add_all_tabs = async (lili: LiliOutput) => {
    const links = current_tabs.value.map((tab, index) => {
        return {
            id: zero_uuid,
            lili_id: zero_uuid,
            order_in_list: index,
            url: tab.url ?? '',
            name: tab.title ?? '',
            description: ''
        };
    });
    await add_link_to_lili(links, lili);
};

export const has_all_tabs = (lili: LiliOutput) => {
    const lili_urls = lili.links.map((link) => link.url);
    return current_tabs.value.every((tab) => lili_urls.includes(tab.url ?? null));
};
