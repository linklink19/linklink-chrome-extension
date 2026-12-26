/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { LiliOutput } from '../models/LiliOutput';
import type { PinnedLilis } from '../models/PinnedLilis';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class PinService {
    /**
     *  Read
     * Get the pinned lists of the user in their sequence, without the ones that the user cannot open now.
     * @returns LiliOutput Successful Response
     * @throws ApiError
     */
    public static pinGet({
        authToken,
    }: {
        authToken?: (string | null),
    }): CancelablePromise<Array<LiliOutput>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/pin/',
            cookies: {
                'auth_token': authToken,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     *  Create
     * Pin lists after the other pinned lists. A list that is pinned already keeps its place. Leaves out an inbox and each list that the user cannot open. Returns the ids of all pinned lists in their sequence.
     * @returns string Successful Response
     * @throws ApiError
     */
    public static pinPost({
        requestBody,
        authToken,
    }: {
        requestBody: PinnedLilis,
        authToken?: (string | null),
    }): CancelablePromise<Array<string>> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/pin/',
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
     *  Order Set
     * Set the sequence of the pinned lists. A pinned list that is not in the request comes after the others. Leaves out a list that is not pinned. Returns the ids of all pinned lists in their sequence.
     * @returns string Successful Response
     * @throws ApiError
     */
    public static pinOrderPut({
        requestBody,
        authToken,
    }: {
        requestBody: PinnedLilis,
        authToken?: (string | null),
    }): CancelablePromise<Array<string>> {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/pin/order',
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
     *  Delete
     * Take the pin off a list. A list without a pin is no error. Returns the ids of all pinned lists in their sequence.
     * @returns string Successful Response
     * @throws ApiError
     */
    public static pinLiliIdDelete({
        liliId,
        authToken,
    }: {
        liliId: string,
        authToken?: (string | null),
    }): CancelablePromise<Array<string>> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/pin/{lili_id}',
            path: {
                'lili_id': liliId,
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
