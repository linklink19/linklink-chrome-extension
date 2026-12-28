// Runs the changes of the popup in the service worker, one after the other.
import type { Link } from '$lib/api/openapi';
import { error_text, RefusedError } from '$lib/api_request';
import { list_make, pages_add } from '$lib/lists/lists';
import { inbox_get, link_places_get, links_delete, links_move, list_delete, list_get } from '$lib/save/inbox_api';
import { page_save } from '$lib/save/page_save';
import { saves_failed_add, saves_failed_remove } from '$lib/save/saves_failed';
import { id_is_new, INBOX_ID, type LinkSource, type Task, type TaskAnswer, type TaskDone } from './task';

const KEY = 'ids_real';
const IDS_COUNT_MAX = 500;

let task_last: Promise<unknown> = Promise.resolve();
/** The links that were there before a save or an add. The undo must not delete them. */
const link_ids_known = new Set<string>();

/** Waits for all earlier tasks, because a task can need the id of a link from the task before. */
export function task_run(task: Task): Promise<TaskAnswer> {
    const answer = task_last.then(async () => {
        try {
            const done = await task_do(task);
            await ids_add(done.ids);
            return { done };
        } catch (reason) {
            return { error: error_text(reason) };
        }
    });
    task_last = answer;
    return answer;
}

async function task_do(task: Task): Promise<TaskDone> {
    switch (task.kind) {
        case 'page_save': {
            const saved = await page_save(task.page);
            if (!saved.link_is_new) link_ids_known.add(saved.link.id);
            return { ids: { [task.link_id]: saved.link.id }, saved };
        }
        case 'links_add': {
            const list_id = await id_real(task.list_id);
            if (task.is_place_unknown) {
                const link_id = await link_id_find(list_id, task.links[0].url ?? '');
                if (link_id !== null) {
                    link_ids_known.add(link_id);
                    return { ids: { [task.links[0].id]: link_id } };
                }
            }
            const links = await links_with_text(task.links, task.source);
            const links_made = await links_keep(links, () => pages_add(list_id, links));
            return { ids: ids_of(task.links, links_made) };
        }
        case 'list_make': {
            const links = await links_with_text(task.links, task.source);
            const list = await links_keep(links, () => list_make(task.name, links));
            return { ids: { [task.list_id]: list.id, ...ids_of(task.links, list.links) } };
        }
        case 'links_move': {
            const link_ids = await Promise.all(task.link_ids.map(id_real));
            const { list_id, list_name } = task;
            const target = list_name === undefined ? { lili_id: await id_real(list_id) } : { list_name };
            const { list } = await links_move(link_ids, target);
            return { ids: list_name === undefined ? {} : { [list_id]: list.id } };
        }
        case 'links_add_undo': {
            const link_ids = await Promise.all(task.link_ids.map(id_real));
            const link_ids_added = link_ids.filter((id) => !link_ids_known.has(id));
            if (link_ids_added.length > 0) await links_delete(link_ids_added);
            return { ids: {} };
        }
        case 'page_remove': {
            // Asks again, because the list can have the page two times, and a different window can change the link.
            const link_ids = await Promise.all(task.link_ids.map(id_real));
            const { links } = await list_get(await id_real(task.list_id));
            const links_removed = links.filter(({ id, url }) => link_ids.includes(id) || url === task.url);
            if (links_removed.length > 0) await links_delete(links_removed.map(({ id }) => id));
            return { ids: {}, link_removed: links_removed[0] };
        }
        case 'list_delete_unused': {
            const list_id = await id_real(task.list_id);
            if ((await list_get(list_id)).links.length === 0) await list_delete(list_id);
            return { ids: {} };
        }
    }
}

/** Null also without an answer, because a second link is better than a lost one. */
async function link_id_find(list_id: string, url: string): Promise<string | null> {
    try {
        const places = await link_places_get(url);
        return places.find(({ lili_id }) => lili_id === list_id)?.link_id ?? null;
    } catch (reason) {
        console.warn(reason);
        return null;
    }
}

/** Keeps the pages for a new try until the API has them, because the popup can be closed when the request fails. */
async function links_keep<T>(links: Link[], request: () => Promise<T>): Promise<T> {
    const pages = links.flatMap(({ url, name }) => (url ? [{ url, name }] : []));
    await saves_failed_add(pages);
    const answer = await request();
    await saves_failed_remove(pages);
    return answer;
}

/** With the name and the description of the user. If the source is gone, the links have the text of the page. */
async function links_with_text(links: Link[], source?: LinkSource): Promise<Link[]> {
    if (source === undefined) return links;
    const link_id = await id_real(source.link_id);
    const list = await list_get(await id_real(source.list_id));
    const link_source = list.links.find(({ id }) => id === link_id);
    return link_source ? links.map((link) => ({ ...link_source, id: link.id })) : links;
}

/** The API gives the new links in the sequence of the request. */
const ids_of = (links: Link[], links_made: Link[]) =>
    Object.fromEntries(links.map(({ id }, index) => [id, links_made[index].id]));

// The ids are in the storage of the session, because Chrome can stop the service worker between two clicks.
async function ids_read(): Promise<Record<string, string>> {
    const { [KEY]: ids } = await chrome.storage.session.get<{ [KEY]?: Record<string, string> }>(KEY);
    return ids ?? {};
}

async function ids_add(ids: Record<string, string>) {
    if (Object.keys(ids).length === 0) return;
    const entries = Object.entries({ ...(await ids_read()), ...ids });
    await chrome.storage.session.set({ [KEY]: Object.fromEntries(entries.slice(-IDS_COUNT_MAX)) });
}

async function id_real(id: string): Promise<string> {
    if (id === INBOX_ID) return (await inbox_get()).id;
    if (!id_is_new(id)) return id;
    const { [id]: id_found } = await ids_read();
    if (id_found === undefined) throw new RefusedError('The step before did not work. Try again.');
    return id_found;
}
