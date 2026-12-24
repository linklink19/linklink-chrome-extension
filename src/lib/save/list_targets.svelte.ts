import type { InboxTarget } from '$lib/api/openapi';
import { error_text } from '$lib/api_request';
import { inbox_targets_get } from './inbox_api';

/** The lists that a link can go to. They keep their order while the view is open, so that no row moves. */
export class ListTargets {
    /** Null until the API answers. */
    all = $state.raw<InboxTarget[] | null>(null);
    error = $state('');

    async load() {
        this.error = '';
        try {
            this.all = await inbox_targets_get();
        } catch (reason) {
            this.error = error_text(reason);
        }
    }

    /** Also adds the list if it is new. */
    links_count_change({ id, name }: { id: string; name: string }, change: number) {
        if (this.all === null) return;
        const is_known = this.all.some((list) => list.id === id);
        this.all = is_known
            ? this.all.map((list) => (list.id === id ? { ...list, n_links: list.n_links + change } : list))
            : [{ id, name, n_links: change }, ...this.all];
    }

    remove(id: string) {
        this.all = this.all?.filter((list) => list.id !== id) ?? null;
    }
}
