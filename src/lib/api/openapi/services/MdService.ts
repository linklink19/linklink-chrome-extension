/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { LiliOutput } from '../models/LiliOutput';
import type { MarkdownImport } from '../models/MarkdownImport';
import type { MarkdownLinkLink } from '../models/MarkdownLinkLink';
import type { MarkdownPreview } from '../models/MarkdownPreview';
import type { MarkdownPreviewInput } from '../models/MarkdownPreviewInput';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class MdService {
    /**
     *  Post New Linklink
     * @returns any Successful Response
     * @throws ApiError
     */
    public static mdPost({
        requestBody,
        authToken,
    }: {
        requestBody: MarkdownLinkLink,
        authToken?: (string | null),
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/md',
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
     *  Import
     * Make a new private list from Markdown, or add its links at the end of a list.
     * @returns LiliOutput Successful Response
     * @throws ApiError
     */
    public static mdImportPost({
        requestBody,
        authToken,
    }: {
        requestBody: MarkdownImport,
        authToken?: (string | null),
    }): CancelablePromise<LiliOutput> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/md/import',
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
     *  Preview
     * Show what an import of the Markdown would add. Changes nothing.
     * @returns MarkdownPreview Successful Response
     * @throws ApiError
     */
    public static mdPreviewPost({
        requestBody,
        authToken,
    }: {
        requestBody: MarkdownPreviewInput,
        authToken?: (string | null),
    }): CancelablePromise<MarkdownPreview> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/md/preview',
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
     *  Read By Id
     * @returns any Successful Response
     * @throws ApiError
     */
    public static mdIdGet({
        id,
        maxNLinks,
        authToken,
    }: {
        id: string,
        maxNLinks?: (number | null),
        authToken?: (string | null),
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/md/{id}',
            path: {
                'id': id,
            },
            cookies: {
                'auth_token': authToken,
            },
            query: {
                'max_n_links': maxNLinks,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     *  Export
     * Get a list as Markdown that an import reads without a change.
     * @returns any Successful Response
     * @throws ApiError
     */
    public static mdIdExportGet({
        id,
        authToken,
    }: {
        id: string,
        authToken?: (string | null),
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/md/{id}/export',
            path: {
                'id': id,
            },
            cookies: {
                'auth_token': authToken,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
