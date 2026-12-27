// Moves the links of the inbox to lists. A move shows at once, and the API gets it after that.
import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import type { Link, LinkSuggestion, ListTarget, Suggestion } from '$lib/api/openapi';
import { error_text } from '$lib/api_request';
import { id_new, type Task } from '$lib/background/task';
import { tasks_send } from '$lib/background/task_send.svelte';
import { inbox_suggestions_get } from '$lib/save/inbox_api';
import { links_shift } from '$lib/save/links_shift';
import { lists } from '$lib/save/list_targets.svelte';

export interface Move {
    list: ListTarget;
    /** The move made the list, so an undo deletes it again. */
    list_is_new: boolean;
    /** Why the undo did not work. */
    error: string;
}

export class InboxSorter {
    /** Null until the API answers. */
    #answers = $state.raw<LinkSuggestion[] | null>(null);
    #inbox: ListTarget;
    /** By the id of the link. A link that moved keeps its place in the view. */
    moves = new SvelteMap<string, Move>();
    /** The links where the user said no to the suggestion. */
    refused = new SvelteSet<string>();
    errors = new SvelteMap<string, string>();

    constructor(inbox_id: string) {
        this.#inbox = { id: inbox_id, name: 'Inbox', is_inbox: true };
    }

    async load() {
        try {
            this.#answers = await inbox_suggestions_get();
        } catch (reason) {
            // Without suggestions, the user can still choose a list for each link.
            console.warn(reason);
            this.#answers = [];
        }
    }

    is_loading = $derived.by(() => this.#answers === null);
    answer = (link: Link) => this.#answers?.find(({ link_id }) => link_id === link.id);

    async move(link: Link, { lili_id, list_name }: Suggestion) {
        const list_is_new = lili_id === null;
        const list = { id: lili_id ?? id_new(), name: list_name, is_inbox: false };
        this.errors.delete(link.id);
        this.moves.set(link.id, { list, list_is_new, error: '' });
        links_shift([link], { from: this.#inbox, to: list });
        const task: Task = {
            kind: 'links_move',
            link_ids: [link.id],
            list_id: list.id,
            ...(list_is_new && { list_name })
        };
        try {
            await tasks_send([task]);
        } catch (reason) {
            links_shift([link], { from: list, to: this.#inbox });
            if (list_is_new) lists.remove(list.id);
            this.moves.delete(link.id);
            this.errors.set(link.id, `Not moved. ${error_text(reason)}`);
        }
    }

    async undo(link: Link) {
        const move = this.moves.get(link.id);
        if (move === undefined) return;
        const { list, list_is_new } = move;
        this.moves.delete(link.id);
        links_shift([link], { from: list, to: this.#inbox });
        if (list_is_new) lists.remove(list.id);
        const tasks: Task[] = [{ kind: 'links_move', link_ids: [link.id], list_id: this.#inbox.id }];
        if (list_is_new) tasks.push({ kind: 'list_delete_unused', list_id: list.id });
        try {
            await tasks_send(tasks);
        } catch (reason) {
            // The move itself can be the request that failed. Then the link is in the inbox.
            if (this.errors.has(link.id)) return;
            links_shift([link], { from: this.#inbox, to: list });
            this.moves.set(link.id, { ...move, error: `Not undone. ${error_text(reason)}` });
        }
    }

    refuse(link: Link) {
        this.errors.delete(link.id);
        if (!this.refused.delete(link.id)) this.refused.add(link.id);
    }
}
