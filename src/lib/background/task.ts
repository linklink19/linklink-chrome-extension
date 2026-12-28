// The changes that the popup gives to the service worker. They finish also if the popup closes directly after a click.
import type { Link, LinkSaved } from '$lib/api/openapi';
import type { Page } from '$lib/save/page';

/** Stands for the inbox while the popup does not know its id. */
export const INBOX_ID = 'inbox';

const ID_NEW_START = 'new-';

/** An id for a link or a list that the API did not make yet. The service worker replaces it with the real one. */
export const id_new = () => `${ID_NEW_START}${crypto.randomUUID()}`;

export const id_is_new = (id: string) => id.startsWith(ID_NEW_START);

/** Lists and links can have an id from `id_new`, if an earlier task makes them. */
export type Task =
    | { kind: 'page_save'; page: Page; link_id: string }
    /**
     * `source` is a link with the text to copy. Without it, the links have their own text. With `is_place_unknown`, the
     * list can have the one link already, and then it gets no second one.
     */
    | { kind: 'links_add'; list_id: string; links: Link[]; source?: LinkSource; is_place_unknown?: boolean }
    | { kind: 'list_make'; list_id: string; name: string; links: Link[]; source?: LinkSource }
    /** With `list_name`, the move makes the list. */
    | { kind: 'links_move'; link_ids: string[]; list_id: string; list_name?: string }
    /** Takes back a save or an add. A link that the inbox had before stays. */
    | { kind: 'links_add_undo'; link_ids: string[] }
    /** Takes all links to the address out of the list. */
    | { kind: 'page_remove'; list_id: string; link_ids: string[]; url: string }
    /** Deletes the list only if it is empty. */
    | { kind: 'list_delete_unused'; list_id: string };

export interface LinkSource {
    list_id: string;
    link_id: string;
}

export interface TaskDone {
    /** The real ids of the new links and lists. */
    ids: Record<string, string>;
    saved?: LinkSaved;
    /** The link that `page_remove` deleted. */
    link_removed?: Link;
}

export type TaskAnswer = { done: TaskDone } | { error: string };
