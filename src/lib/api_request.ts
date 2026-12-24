import { ApiError, type CancelablePromise } from '$lib/api/openapi';

const REQUEST_SECONDS_MAX = 10;

/** Stops a request that gets no answer, so that no view waits forever. */
export async function with_time_limit<T>(request: CancelablePromise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout>;
    const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            // First the error, because `cancel` rejects the request too.
            reject(new Error(`No answer in ${REQUEST_SECONDS_MAX} seconds`));
            request.cancel();
        }, REQUEST_SECONDS_MAX * 1000);
    });
    return Promise.race([request, limit]).finally(() => clearTimeout(timer));
}

/** Why a request failed and what the user can do, in one or two sentences. */
export function error_text(error: unknown): string {
    console.warn(error);
    if (!(error instanceof ApiError)) return 'LinkLink cannot be reached. Check your connection, then try again.';
    if (error.status === 400) return 'LinkLink does not accept this address or name. Change it, then try again.';
    if (error.status === 401) return 'You are not logged in any more. Open the extension again to log in.';
    if (error.status === 403) return 'You do not have the permission to change this list.';
    if (error.status === 404) return 'This does not exist any more. Open the extension again to see the current state.';
    return 'LinkLink has a problem at the moment. Try again in a few minutes.';
}
