// The operations of `contract/inbox.md`. The generated client replaces this file when the API document has them.
import { type LiliOutput, type Link, OpenAPI } from '$lib/api/openapi';
import { request } from '$lib/api/openapi/core/request';
import { with_time_limit } from '$lib/api_request';
import type { Page } from './page';

/** Without `lili_id`: a new list with this name. */
export interface Suggestion {
    lili_id: string | null;
    list_name: string;
}

export interface ListTarget {
    id: string;
    name: string;
    is_inbox: boolean;
}

export interface LinkSaved {
    link: Link;
    /** Where the link is now. */
    list: ListTarget;
    suggestion: Suggestion | null;
}

export interface LinksMoved {
    links: Link[];
    list: ListTarget;
    list_is_new: boolean;
}

export interface InboxTarget {
    id: string;
    name: string;
    n_links: number;
}

/** An existing list, or the name of a new one. */
export type MoveTarget = { lili_id: string } | { list_name: string };

export interface AccountSettings {
    save_mode: 'confirm' | 'automatic';
}

function api<T>(method: 'GET' | 'POST' | 'PUT', url: string, body?: object): Promise<T> {
    return with_time_limit(request<T>(OpenAPI, { method, url, body, mediaType: body && 'application/json' }));
}

export const inbox_get = () => api<LiliOutput>('GET', '/inbox');

export const inbox_link_save = ({ url, name }: Page) =>
    api<LinkSaved>('POST', '/inbox/links', { url, name, description: null });

export const inbox_targets_get = () => api<InboxTarget[]>('GET', '/inbox/targets');

export const links_move = (link_ids: string[], target: MoveTarget) =>
    api<LinksMoved>('POST', '/link/move', { link_ids, lili_id: null, list_name: null, ...target });

export const account_settings_get = () => api<AccountSettings>('GET', '/account/settings');

export const account_settings_save = (settings: AccountSettings) =>
    api<AccountSettings>('PUT', '/account/settings', settings);
