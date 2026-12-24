import { type AccountInfo, ApiError, AuthService } from '$lib/api/openapi';
import { with_time_limit } from '$lib/api_request';

/** Gets the account, with new tokens if the old ones are too old. `null`: not logged in. */
export async function account_load(): Promise<AccountInfo | null> {
    const account = await with_time_limit(AuthService.authCheckAuthGet({}));
    if (account) return account;
    try {
        await with_time_limit(AuthService.authRefreshTokensPost({}));
    } catch (error) {
        const guard_logged_out = error instanceof ApiError && error.status < 500;
        if (guard_logged_out) return null;
        throw error;
    }
    return await with_time_limit(AuthService.authCheckAuthGet({}));
}
