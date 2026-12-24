/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { InboxTarget } from '../models/InboxTarget';
import type { LiliOutput } from '../models/LiliOutput';
import type { LinkSaved } from '../models/LinkSaved';
import type { LinkSaveInput } from '../models/LinkSaveInput';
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
     * Save a link to the inbox, or to the suggested list when the save mode is automatic.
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
     *  Suggestions
     * Get the links of the inbox that have a suggested list.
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
