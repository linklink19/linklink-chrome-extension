import { OpenAPI } from '$lib/api/openapi';
import { API_URL } from '$lib/constants';

/** The popup and the service worker each have their own copy of the client, so both call this at the start. */
export function api_configure() {
    OpenAPI.BASE = API_URL;
    // Without these, the browser does not send the login cookies.
    OpenAPI.CREDENTIALS = 'include';
    OpenAPI.WITH_CREDENTIALS = true;
}
