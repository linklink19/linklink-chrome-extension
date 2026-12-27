import { login } from '$lib/account/account';
import { LoginEndedError } from '$lib/account/login';
import { ApiError, type CancelablePromise } from '$lib/api/openapi';
import { with_time_limit } from '$lib/time_limit';

/** All requests go through this, except the ones for the login itself: a time limit, and new tokens when necessary. */
export const api_request = <T>(send: () => CancelablePromise<T>, seconds_max?: number): Promise<T> =>
    login.request(() => with_time_limit(send(), seconds_max));

/** The API refused a request. The message is for the user. */
export class RefusedError extends Error {}

const TEXT_LOGGED_OUT = 'You are not logged in any more. Open the extension again to log in.';

/** Why a request failed and what the user can do, in one or two sentences. */
export function error_text(error: unknown): string {
    console.warn(error);
    if (error instanceof LoginEndedError) return TEXT_LOGGED_OUT;
    if (error instanceof RefusedError) return error.message;
    if (!(error instanceof ApiError)) return 'LinkLink cannot be reached. Check your connection, then try again.';
    if (error.status === 400) return 'LinkLink does not accept this address or name. Change it, then try again.';
    if (error.status === 401) return TEXT_LOGGED_OUT;
    if (error.status === 403) return 'You do not have the permission to change this list.';
    if (error.status === 404) return 'This does not exist any more. Open the extension again to see the current state.';
    return 'LinkLink has a problem at the moment. Try again in a few minutes.';
}
