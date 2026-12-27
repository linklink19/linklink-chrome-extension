import type { LiliOutput, Link, ListTarget } from '$lib/api/openapi';

/** A list, or the inbox, that has a link to the page. */
export interface Place {
    list: ListTarget;
    /** More than one if the list has the page two times. */
    links: Link[];
    /** `earlier`: the link was there before the popup opened. `automatic`: LinkLink selected the list by itself. */
    origin: 'earlier' | 'popup' | 'automatic';
    /** The user made the list with this link, so the list goes away again with it. */
    list_is_new: boolean;
    /** False for a list of someone else that the user can only read. */
    can_edit: boolean;
}

/** All places of one page. The actions of the user and the answers of the API come in any sequence. */
export class PagePlaces {
    all = $state.raw<Place[]>([]);
    /** The links that an action here changed. An answer of the API can be older than the action. */
    #link_ids_changed: string[] = [];

    editable = $derived(this.all.filter(({ can_edit }) => can_edit));
    inbox = $derived(this.all.find(({ list }) => list.is_inbox) ?? null);
    /**
     * The place that loses the link when the user clicks a different list. Null with two or more lists, because nothing
     * says which one the user means. Then a click only adds.
     */
    source = $derived(this.inbox ?? (this.editable.length === 1 ? this.editable[0] : null));

    has_list = (list_id: string | null) => this.all.some(({ list }) => list.id === list_id);

    put(place: Place) {
        this.#changed_add(place.links);
        const place_before = this.all.find(({ list }) => list.id === place.list.id);
        const links = [...place.links, ...links_without(place_before?.links ?? [], place.links)];
        this.all = [...this.all.filter((other) => other !== place_before), { ...place, links }];
    }

    take(links: Link[]) {
        this.#changed_add(links);
        this.all = this.all
            .map((place) => ({ ...place, links: links_without(place.links, links) }))
            .filter((place) => place.links.length > 0);
    }

    /** Adds the links to this address that an answer of the API has. */
    find(lists: LiliOutput[], url: string, is_inbox: boolean) {
        const places = [...this.all];
        for (const { id, name, links, permissions } of lists) {
            const links_found = links.filter((link) => link.url === url && !this.#link_ids_changed.includes(link.id));
            if (links_found.length === 0) continue;
            const index = places.findIndex(({ list }) => list.id === id);
            if (index >= 0) {
                const links_known = places[index].links;
                places[index] = {
                    ...places[index],
                    links: [...links_known, ...links_without(links_found, links_known)]
                };
            } else {
                const list = { id, name, is_inbox };
                const can_edit = permissions.includes('edit');
                places.push({ list, links: links_found, origin: 'earlier', list_is_new: false, can_edit });
            }
        }
        this.all = places;
    }

    #changed_add(links: Link[]) {
        this.#link_ids_changed.push(...links.map(({ id }) => id));
    }
}

function links_without(links: Link[], links_removed: Link[]): Link[] {
    const ids = links_removed.map(({ id }) => id);
    return links.filter(({ id }) => !ids.includes(id));
}
