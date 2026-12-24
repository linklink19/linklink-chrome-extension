import type { CancelablePromise } from '$lib/api/openapi';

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
