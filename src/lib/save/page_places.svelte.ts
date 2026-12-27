import type { Link, ListTarget } from '$lib/api/openapi';
import { id_real } from '$lib/background/task_send.svelte';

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

/** The page leaves one place and comes to another one. */
export interface PlaceChange {
    from: Place | null;
    to: Place | null;
}

const list_is_same = (first: ListTarget, second: ListTarget) =>
    first.is_inbox ? second.is_inbox : !second.is_inbox && id_real(first.id) === id_real(second.id);

function places_change(places: Place[], { from, to }: PlaceChange): Place[] {
    const others = places.filter(({ list }) => ![from, to].some((place) => place && list_is_same(place.list, list)));
    return to ? [...others, to] : others;
}

/** All places of one page: what the API said, and on top of it the changes that the API did not answer yet. */
export class PagePlaces {
    #known = $state.raw<Place[]>([]);
    #changes = $state.raw<PlaceChange[]>([]);
    /** Counts the changes. An answer of the API is too old if this is different from the time of its request. */
    version = 0;

    all = $derived(
        this.#changes
            .reduce(places_change, this.#known)
            .map((place) => ({ ...place, list: { ...place.list, id: id_real(place.list.id) } }))
    );
    editable = $derived(this.all.filter(({ can_edit }) => can_edit));
    inbox = $derived(this.all.find(({ list }) => list.is_inbox) ?? null);
    /**
     * The place that loses the link when the user selects a different list. Null with two or more lists, because nothing
     * says which one the user means. Then the link stays in all of them.
     */
    source = $derived(this.inbox ?? (this.editable.length === 1 ? this.editable[0] : null));

    has_list = (list_id: string | null) => this.all.some(({ list }) => list.id === list_id);

    /** Shows the change at once. If the request fails, the places are again as before. */
    async change<T>(change: PlaceChange, request: () => Promise<T>): Promise<T> {
        this.version += 1;
        this.#changes = [...this.#changes, change];
        try {
            const answer = await request();
            this.#known = places_change(this.#known, change);
            return answer;
        } finally {
            this.#changes = this.#changes.filter((other) => other !== change);
        }
    }

    /** Sets the answer of the API. A place keeps what the popup knows about it. */
    set(places: Place[]) {
        const known = this.#known;
        this.#known = places.map((place) => {
            const place_known = known.find(({ list }) => list_is_same(list, place.list));
            return place_known ? { ...place_known, links: place.links } : place;
        });
    }
}
