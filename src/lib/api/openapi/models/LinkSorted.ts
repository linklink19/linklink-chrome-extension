/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { Link } from './Link';
import type { ListTarget } from './ListTarget';
import type { Suggestion } from './Suggestion';
/**
 * A saved link as it is now. `is_sorting`: the server can still change it.
 */
export type LinkSorted = {
    choices: Array<Suggestion>;
    is_sorting: boolean;
    link: Link;
    list: ListTarget;
    suggestion: (Suggestion | null);
};

