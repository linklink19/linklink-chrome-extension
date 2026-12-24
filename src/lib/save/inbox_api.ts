// The operations of the inbox, each with a time limit.
import {
    AccountService,
    type AccountSettings,
    InboxService,
    LiliService,
    type Link,
    LinkService
} from '$lib/api/openapi';
import { api_request } from '$lib/api_request';
import type { Page } from './page';

/** An existing list, or the name of a new one. */
export type MoveTarget = { lili_id: string } | { list_name: string };

export const inbox_get = () => api_request(() => InboxService.inboxGet({}));

export const inbox_link_save = ({ url, name }: Page) =>
    api_request(() => InboxService.inboxLinksPost({ requestBody: { url, name } }));

/** Adds a link that was saved before, with its name and description. */
export const inbox_link_restore = (inbox_id: string, link: Link) =>
    api_request(() => LinkService.linkPost({ liliId: inbox_id, requestBody: [{ ...link, lili_id: inbox_id }] }));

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
