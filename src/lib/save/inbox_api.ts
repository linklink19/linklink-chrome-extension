// The operations of the inbox, each with a time limit.
import { AccountService, type AccountSettings, InboxService, LiliService, LinkService } from '$lib/api/openapi';
import { api_request } from '$lib/api_request';
import type { Page } from './page';

/** An existing list, or the name of a new one. */
export type MoveTarget = { lili_id: string } | { list_name: string };

export const inbox_get = () => api_request(() => InboxService.inboxGet({}));

/** Answers as soon as the link is in the inbox. The server finds a list for it after that. */
export const inbox_link_save = ({ url, name }: Page) =>
    api_request(() => InboxService.inboxLinksPost({ requestBody: { url, name, sort: 'save_mode' } }));

/** The server waits for its result at most 25 seconds. */
const SORTED_SECONDS_MAX = 30;

/** Waits for the suggestion of a link that was saved, and for its move. */
export const link_sorted_get = (link_id: string) =>
    api_request(() => InboxService.inboxLinksLinkIdGet({ linkId: link_id }), SORTED_SECONDS_MAX);

/** The own lists that have the address, and the inbox. */
export const link_places_get = (url: string) => api_request(() => LinkService.linkPlacesGet({ url }));

export const inbox_suggestions_get = () => api_request(() => InboxService.inboxSuggestionsGet({}));

export const list_get = (id: string) => api_request(() => LiliService.liliIdGet({ id }));

export const list_delete = (id: string) => api_request(() => LiliService.liliIdDelete({ id }));

export const links_delete = (link_ids: string[]) =>
    api_request(() => LinkService.linkDelete({ requestBody: link_ids }));

export const inbox_targets_get = () => api_request(() => InboxService.inboxTargetsGet({}));

export const links_move = (link_ids: string[], target: MoveTarget) =>
    api_request(() => LinkService.linkMovePost({ requestBody: { link_ids, ...target } }));

export const account_settings_get = () => api_request(() => AccountService.accountSettingsGet({}));

export const account_settings_save = (settings: AccountSettings) =>
    api_request(() => AccountService.accountSettingsPut({ requestBody: settings }));
