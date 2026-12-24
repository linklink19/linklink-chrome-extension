import { type AccountInfo, ApiError, AuthService } from '$lib/api/openapi';
import { with_time_limit } from '$lib/time_limit';
import { Login } from './login';

/** Gives `value` if the API refuses the token. */
const if_refused =
    <T>(value: T) =>
    (error: unknown): T => {
        if (error instanceof ApiError && error.status < 500) return value;
        throw error;
    };

/** The popup and the service worker each have their own. */
export const login = new Login<AccountInfo>(
    () => with_time_limit(AuthService.authCheckAuthGet({})).catch(if_refused(null)),
    () => with_time_limit(AuthService.authRefreshTokensPost({})).catch(if_refused(undefined))
);
