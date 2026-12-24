// The operations of the inbox, each with a time limit.
import {
    AccountService,
    type AccountSettings,
    InboxService,
    LiliService,
    type Link,
    LinkService
} from '$lib/api/openapi';
import { with_time_limit } from '$lib/api_request';
import type { Page } from './page';

/** An existing list, or the name of a new one. */
export type MoveTarget = { lili_id: string } | { list_name: string };

export const inbox_get = () => with_time_limit(InboxService.inboxGet({}));

export const inbox_link_save = ({ url, name }: Page) =>
    with_time_limit(InboxService.inboxLinksPost({ requestBody: { url, name } }));

/** Adds a link that was saved before, with its name and description. */
export const inbox_link_restore = (inbox_id: string, link: Link) =>
    with_time_limit(LinkService.linkPost({ liliId: inbox_id, requestBody: [{ ...link, lili_id: inbox_id }] }));

export const list_get = (id: string) => with_time_limit(LiliService.liliIdGet({ id }));

export const list_delete = (id: string) => with_time_limit(LiliService.liliIdDelete({ id }));

export const links_delete = (link_ids: string[]) => with_time_limit(LinkService.linkDelete({ requestBody: link_ids }));

export const inbox_targets_get = () => with_time_limit(InboxService.inboxTargetsGet({}));

export const links_move = (link_ids: string[], target: MoveTarget) =>
    with_time_limit(LinkService.linkMovePost({ requestBody: { link_ids, ...target } }));

export const account_settings_get = () => with_time_limit(AccountService.accountSettingsGet({}));

export const account_settings_save = (settings: AccountSettings) =>
    with_time_limit(AccountService.accountSettingsPut({ requestBody: settings }));
