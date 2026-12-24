// Stored data can come from an older version of the extension, so its type is not certain.

export const is_object = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Gives the initial value if the text is not JSON or has the wrong shape. */
export function stored_parse<T>(json: string | null, is_valid: (value: unknown) => boolean, value_initial: T): T {
    if (json === null) return value_initial;
    try {
        const value: unknown = JSON.parse(json);
        if (value === null || is_valid(value)) return (value ?? value_initial) as T;
    } catch (error) {
        console.warn(error);
    }
    return value_initial;
}
