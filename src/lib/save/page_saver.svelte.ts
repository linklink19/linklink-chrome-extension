import type { LiliOutput, Link, LinkSorted, ListTarget, Suggestion } from '$lib/api/openapi';
import { error_text } from '$lib/api_request';
import { id_is_new, id_new, INBOX_ID, type LinkSource, type Task, type TaskDone } from '$lib/background/task';
import { id_real, tasks_send, tasks_settled } from '$lib/background/task_send.svelte';
import { inbox_store } from '$lib/stores.svelte';
import { zero_uuid } from '$lib/uuid';
import { inbox_get, link_places_get, link_sorted_get, type MoveTarget } from './inbox_api';
import { links_shift } from './links_shift';
import { lists } from './list_targets.svelte';
import { type Page, page_can_be_saved } from './page';
import { PagePlaces, type Place, type PlaceChange } from './page_places.svelte';
import type { PageSaved } from './page_save';

/** The result of the last action, with the ways back. */
export interface Message {
    /** `inbox`: a new link in the inbox. `automatic`: LinkLink moved it from there to a list. */
    kind: 'inbox' | 'automatic' | 'action';
    text: string;
    undo?: () => void;
}

type SortedResult = Pick<LinkSorted, 'list' | 'suggestion'>;

interface Action extends PlaceChange {
    links: Link[];
    tasks: Task[];
    message: Message | null;
    /** Comes back with the reason if the request fails, so that the user can try an undo again. */
    message_failed?: Message | null;
    /** What did not work, for example "Not added to Recipes." */
    failure: string;
}

/** A longer wait shows no suggestion. The view of the inbox has it later. */
const SORTED_TRIES_MAX = 2;
const PLACES_TRIES_MAX = 3;

const link_ids = (links: Link[]) => links.map(({ id }) => id);
const message_automatic = ({ name }: ListTarget): Message => ({ kind: 'automatic', text: `Moved to ${name}` });
const name_of = (list: ListTarget) => (list.is_inbox ? 'your inbox' : list.name);

/** The page of the popup, with everything that the user does with it. It stays while the user goes to other views. */
export class PageSaver {
    readonly page: Page;
    readonly can_be_saved: boolean;
    readonly places = new PagePlaces();
    message = $state.raw<Message | null>(null);
    suggestion = $state.raw<Suggestion | null>(null);
    /** The server still looks for a list. */
    is_sorting = $state(false);
    /** Why the last action failed. */
    error = $state('');
    /** The link that the user removed here, with the name and the description of the user. */
    #link_removed: Link | null = null;
    #suggestion_removed: Suggestion | null = null;
    /** False until the API said where the page is. The stored lists show before that. */
    #are_places_known = false;
    /** Counts the saves to the inbox. A suggestion for an older one is not shown. */
    #saves_count = 0;

    constructor(page: Page, saved: PageSaved | null) {
        this.page = page;
        this.can_be_saved = page_can_be_saved(page);
        if (saved === null) return;
        // The save by the shortcut or the right-click menu has the same message as a save here.
        const { link, link_is_new, list } = saved;
        const place: Place = { ...this.#place_new(list, [link]), origin: list.is_inbox ? 'popup' : 'automatic' };
        this.places.set([place]);
        if (!list.is_inbox) {
            this.message = message_automatic(list);
            return;
        }
        this.message = {
            kind: 'inbox',
            text: link_is_new ? 'Saved to your inbox' : 'Already in your inbox',
            undo: link_is_new ? () => this.#add_undo(place) : undefined
        };
        this.#sorted_wait(link, saved);
    }

    is_in_inbox = $derived.by(() => this.places.inbox !== null);
    /** The list that the user or LinkLink selected here. A list from before does not lose its link to the inbox. */
    place_popup = $derived.by(() =>
        !this.is_in_inbox && this.places.source?.origin !== 'earlier' ? this.places.source : null
    );
    /** The question to the user. To say yes to a list that has the page would make a second link there. */
    question = $derived.by(() =>
        this.is_in_inbox && this.suggestion && !this.places.has_list(this.suggestion.lili_id) ? this.suggestion : null
    );

    // load

    /** Gets the inbox and the places of the page. A view can call it again to get the current state. */
    async load() {
        const inbox = this.#inbox_load();
        if (this.can_be_saved) await this.#places_load(inbox).catch((reason) => (lists.error = error_text(reason)));
        else await lists.load();
    }

    async #places_load(inbox: Promise<LiliOutput | null>) {
        for (let tries = 0; tries < PLACES_TRIES_MAX; tries++) {
            await tasks_settled();
            const { version } = this.places;
            const [found] = await Promise.all([link_places_get(this.page.url), lists.load()]);
            const inbox_id = inbox_store.value?.id ?? (await inbox)?.id;
            // The user did something in this time, so the answer is too old.
            if (version !== this.places.version) continue;
            this.#are_places_known = true;
            this.places.set([
                ...places_of(found, this.page, inbox_id),
                ...lists.lists_foreign.flatMap((list) => place_foreign(list, this.page))
            ]);
            return;
        }
    }

    async #inbox_load(): Promise<LiliOutput | null> {
        await tasks_settled();
        const { version } = this.places;
        try {
            const inbox = await inbox_get();
            if (version === this.places.version) inbox_store.value = inbox;
            return inbox;
        } catch (reason) {
            // No message: the user can save the page without this answer.
            console.warn(reason);
            return null;
        }
    }

    // actions

    async inbox_add() {
        const from = this.place_popup;
        if (from) {
            await this.#move(from, this.#place_new(this.#inbox_target(), from.links));
            return;
        }
        const link_removed = this.#link_removed;
        const link = link_removed ? { ...link_removed, id: id_new() } : link_of(this.page);
        const list = this.#inbox_target();
        const to = this.#place_new(list, [link]);
        const message: Message = { kind: 'inbox', text: 'Saved to your inbox', undo: () => this.#add_undo(to) };
        this.suggestion = null;
        if (link_removed) {
            this.suggestion = this.#suggestion_removed;
            // With the text of the user, which a new save does not have.
            await this.#act({
                from: null,
                to,
                links: [link],
                message,
                failure: 'Not saved.',
                tasks: [{ kind: 'links_add', list_id: list.id, links: [link] }]
            });
            return;
        }
        this.is_sorting = true;
        const done = await this.#act({
            from: null,
            to,
            links: [link],
            message,
            failure: 'Not saved.',
            tasks: [{ kind: 'page_save', page: this.page, link_id: link.id }]
        });
        const saved = done?.[0].saved;
        if (!saved) {
            this.is_sorting = false;
            return;
        }
        if (!saved.link_is_new) {
            // An undo must not remove a link that was there before.
            if (this.message === message) this.message = { kind: 'inbox', text: 'Already in your inbox' };
            links_shift([link], { from: list, to: null });
        }
        await this.#sorted_wait(saved.link, saved);
    }

    /** A click on the button of a row. */
    async list_add(target: MoveTarget) {
        const list = this.#list_target(target);
        const list_is_new = 'list_name' in target;
        const from = this.places.source;
        if (from) {
            await this.#move(from, { ...this.#place_new(list, from.links), list_is_new });
            return;
        }
        const link = this.#link_removed ? { ...this.#link_removed, id: id_new() } : link_of(this.page);
        await this.#add({ ...this.#place_new(list, [link]), list_is_new });
    }

    /** Adds the page to one more list, and leaves it in all others. */
    async list_copy(target: MoveTarget) {
        const place = this.places.source ?? this.places.editable[0];
        // With the name and the description of the user.
        const source = { list_id: place.list.id, link_id: place.links[0].id };
        const to = this.#place_new(this.#list_target(target), [link_of(this.page)]);
        await this.#add({ ...to, list_is_new: 'list_name' in target }, source);
    }

    async list_empty_make(list_name: string) {
        const list = this.#list_target({ list_name });
        const undo = () => {
            lists.remove(list.id);
            this.#act({
                from: null,
                to: null,
                links: [],
                message: null,
                message_failed: this.message,
                failure: `${list_name} is not deleted.`,
                tasks: [{ kind: 'list_delete_unused', list_id: list.id }]
            }).then((done) => done ?? links_shift([], { from: null, to: list }));
        };
        links_shift([], { from: null, to: list });
        const done = await this.#act({
            from: null,
            to: null,
            links: [],
            failure: `The list ${list_name} was not made.`,
            tasks: [{ kind: 'list_make', list_id: list.id, name: list_name, links: [] }],
            message: { kind: 'action', text: `Made the empty list ${list_name}`, undo }
        });
        if (done === null) lists.remove(list.id);
    }

    async place_remove(list_id: string) {
        const place = this.places.all.find(({ list }) => list.id === list_id);
        if (place === undefined) return;
        const { list, links } = place;
        this.#suggestion_removed = list.is_inbox ? this.suggestion : null;
        if (list.is_inbox) this.suggestion = null;
        this.#link_removed = links[0];
        const done = await this.#act({
            from: place,
            to: null,
            links,
            message: null,
            failure: `Not removed from ${name_of(list)}.`,
            tasks: [
                { kind: 'page_remove', list_id, link_ids: link_ids(links), url: this.page.url },
                ...tasks_unused(place)
            ]
        });
        if (done === null) this.#link_removed = null;
        else if (done[0].link_removed) this.#link_removed = done[0].link_removed;
    }

    /** "No" to the suggestion: the page stays in the inbox. */
    suggestion_refuse() {
        this.suggestion = null;
        if (this.message?.kind === 'inbox') this.message = null;
    }

    message_end() {
        this.message = null;
    }

    // changes

    async #add(to: Place, source?: LinkSource) {
        const { list, links, list_is_new } = to;
        await this.#act({
            from: null,
            to,
            links,
            failure: `Not added to ${name_of(list)}.`,
            tasks: [
                list_is_new
                    ? { kind: 'list_make', list_id: list.id, name: list.name, links, source }
                    : { kind: 'links_add', list_id: list.id, links, source, is_place_unknown: !this.#are_places_known }
            ],
            message: { kind: 'action', text: `Added to ${name_of(list)}`, undo: () => this.#add_undo(to) }
        });
    }

    #add_undo(place: Place) {
        const { list, links } = place;
        if (list.is_inbox) this.suggestion = null;
        this.#act({
            from: place,
            to: null,
            links,
            message: null,
            message_failed: this.message,
            failure: `Still in ${name_of(list)}.`,
            tasks: [{ kind: 'links_add_undo', link_ids: link_ids(links) }, ...tasks_unused(place)]
        });
    }

    async #move(from: Place, to: Place) {
        const { list, links, list_is_new } = to;
        const verb = from.list.is_inbox ? 'Added' : 'Moved';
        const suggestion_before = this.suggestion;
        const undo = () => {
            this.suggestion = suggestion_before;
            this.#act({
                from: to,
                to: from,
                links,
                message: null,
                message_failed: this.message,
                failure: `Still in ${name_of(list)}.`,
                tasks: [{ kind: 'links_move', link_ids: link_ids(links), list_id: from.list.id }, ...tasks_unused(to)]
            });
        };
        this.suggestion = null;
        const done = await this.#act({
            from,
            to,
            links,
            failure: `Not ${verb.toLowerCase()} to ${name_of(list)}.`,
            tasks: [
                {
                    kind: 'links_move',
                    link_ids: link_ids(links),
                    list_id: list.id,
                    ...(list_is_new && { list_name: list.name })
                }
            ],
            message: { kind: 'action', text: `${verb} to ${name_of(list)}`, undo }
        });
        if (done === null) this.suggestion = suggestion_before;
    }

    /** Shows the action at once. If the API refuses it, takes it back with a message. Null: it did not work. */
    async #act({
        from,
        to,
        links,
        tasks,
        message,
        message_failed = null,
        failure
    }: Action): Promise<TaskDone[] | null> {
        this.error = '';
        this.message = message;
        const shift = { from: from?.list ?? null, to: to?.list ?? null };
        links_shift(links, shift);
        if (from && tasks.some(({ kind }) => kind === 'list_delete_unused')) lists.remove(from.list.id);
        try {
            return await this.places.change({ from, to }, () => tasks_send(tasks));
        } catch (reason) {
            // If the save failed too, the link was never in the inbox.
            const is_unsaved = links.some(({ id }) => id_is_new(id_real(id)));
            links_shift(links, { from: shift.to, to: shift.from?.is_inbox && is_unsaved ? null : shift.from });
            if (to?.list_is_new) lists.remove(to.list.id);
            // Not the message of a newer action.
            if (this.message === message) this.message = message_failed;
            this.error = `${failure} ${error_text(reason)}`;
            return null;
        }
    }

    // suggestion

    /** Shows the suggestion when the server has it, or that the server moved the link. */
    async #sorted_wait({ id }: Link, saved?: SortedResult) {
        const save = ++this.#saves_count;
        this.is_sorting = true;
        try {
            const sorted = await sorted_get(id, saved);
            if (save !== this.#saves_count || sorted === null) return;
            this.#sorted_show(sorted);
        } catch (reason) {
            // The link is in the inbox, and its suggestion is there later.
            console.warn(reason);
        } finally {
            if (save === this.#saves_count) this.is_sorting = false;
        }
    }

    #sorted_show({ list, suggestion }: SortedResult) {
        const from = this.places.inbox;
        // The user removed the link or moved it.
        if (from === null) return;
        if (list.is_inbox) {
            this.suggestion = suggestion;
            return;
        }
        const { links } = from;
        const to: Place = { ...this.#place_new(list, links), origin: 'automatic' };
        links_shift(links, { from: from.list, to: list });
        // The server did it already, so there is no request.
        this.places.change({ from, to }, async () => {});
        // Not over the result of a newer action.
        if (this.message === null || this.message.kind === 'inbox') this.message = message_automatic(list);
    }

    // targets

    #place_new = (list: ListTarget, links: Link[]): Place => ({
        list,
        links,
        origin: 'popup',
        list_is_new: false,
        can_edit: true
    });

    #inbox_target = (): ListTarget => ({ id: inbox_store.value?.id ?? INBOX_ID, name: 'Inbox', is_inbox: true });

    #list_target(target: MoveTarget): ListTarget {
        if ('list_name' in target) return { id: id_new(), name: target.list_name, is_inbox: false };
        const name = lists.all?.find(({ id }) => id === target.lili_id)?.name ?? this.suggestion?.list_name ?? '';
        return { id: target.lili_id, name, is_inbox: false };
    }
}

async function sorted_get(link_id: string, saved?: SortedResult): Promise<SortedResult | null> {
    // An API from before this change waits for the result, and gives it with the save.
    if (saved && (saved.suggestion !== null || !saved.list.is_inbox)) return saved;
    for (let tries = 0; tries < SORTED_TRIES_MAX; tries++) {
        const sorted = await link_sorted_get(link_id);
        if (!sorted.is_sorting) return sorted;
    }
    return null;
}

/** The user made the list with this link, so it has no use without it. */
const tasks_unused = ({ list, list_is_new }: Place): Task[] =>
    list_is_new ? [{ kind: 'list_delete_unused', list_id: list.id }] : [];

const link_of = ({ url, name }: Page): Link => ({
    id: id_new(),
    lili_id: zero_uuid,
    order_in_list: 0,
    url,
    name: name ?? '',
    description: ''
});

function places_of(found: { lili_id: string; link_id: string }[], page: Page, inbox_id?: string): Place[] {
    return [...new Set(found.map(({ lili_id }) => lili_id))].map((id) => {
        const is_inbox = id === inbox_id;
        const links = found
            .filter(({ lili_id }) => lili_id === id)
            .map(({ link_id }) => ({ ...link_of(page), id: link_id, lili_id: id }));
        const name = lists.all?.find((list) => list.id === id)?.name ?? '';
        return { list: { id, name, is_inbox }, links, origin: 'earlier', list_is_new: false, can_edit: true };
    });
}

/** The API gives only the own places of the page. */
function place_foreign({ id, name, links, permissions }: LiliOutput, { url }: Page): Place[] {
    const links_found = links.filter((link) => link.url === url);
    if (links_found.length === 0) return [];
    const list = { id, name, is_inbox: false };
    const can_edit = permissions.includes('edit');
    return [{ list, links: links_found, origin: 'earlier', list_is_new: false, can_edit }];
}

let saver: PageSaver | null = null;

/** One for each opening of the popup. */
export function page_saver(page_current: Page, saved: PageSaved | null): PageSaver {
    // Outside of the view that asks first. Else its values stop when the user leaves this view.
    if (saver === null) $effect.root(() => void (saver = new PageSaver(saved?.page ?? page_current, saved)));
    return saver!;
}
