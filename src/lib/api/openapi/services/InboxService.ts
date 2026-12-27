/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { InboxTarget } from '../models/InboxTarget';
import type { LiliOutput } from '../models/LiliOutput';
import type { LinkSaved } from '../models/LinkSaved';
import type { LinkSaveInput } from '../models/LinkSaveInput';
import type { LinkSorted } from '../models/LinkSorted';
import type { LinkSuggestion } from '../models/LinkSuggestion';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class InboxService {
    /**
     *  Read
     * Get the inbox. Makes it at the first use.
     * @returns LiliOutput Successful Response
     * @throws ApiError
     */
    public static inboxGet({
        authToken,
    }: {
        authToken?: (string | null),
    }): CancelablePromise<LiliOutput> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/inbox',
            cookies: {
                'auth_token': authToken,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     *  Save
     * Save a link to the inbox. With `sort`, the answer comes immediately, and the server finds the title and the list after it. Without `sort`, the answer waits for them for a short time.
     * @returns LinkSaved Successful Response
     * @throws ApiError
     */
    public static inboxLinksPost({
        requestBody,
        authToken,
    }: {
        requestBody: LinkSaveInput,
        authToken?: (string | null),
    }): CancelablePromise<LinkSaved> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/inbox/links',
            cookies: {
                'auth_token': authToken,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     *  Sorted Read
     * Wait until the server is done with a saved link. Get the link, its list and the suggestion.
     * @returns LinkSorted Successful Response
     * @throws ApiError
     */
    public static inboxLinksLinkIdGet({
        linkId,
        authToken,
    }: {
        linkId: string,
        authToken?: (string | null),
    }): CancelablePromise<LinkSorted> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/inbox/links/{link_id}',
            path: {
                'link_id': linkId,
            },
            cookies: {
                'auth_token': authToken,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     *  Suggestions
     * Get the links of the inbox that have a suggested list, lists to choose from, or no matching list. A link without an answer yet is not here.
     * @returns LinkSuggestion Successful Response
     * @throws ApiError
     */
    public static inboxSuggestionsGet({
        authToken,
    }: {
        authToken?: (string | null),
    }): CancelablePromise<Array<LinkSuggestion>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/inbox/suggestions',
            cookies: {
                'auth_token': authToken,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     *  Targets
     * Get the own lists without the inbox, last edited first.
     * @returns InboxTarget Successful Response
     * @throws ApiError
     */
    public static inboxTargetsGet({
        authToken,
    }: {
        authToken?: (string | null),
    }): CancelablePromise<Array<InboxTarget>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/inbox/targets',
            cookies: {
                'auth_token': authToken,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
