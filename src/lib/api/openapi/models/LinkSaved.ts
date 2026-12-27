/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { Link } from './Link';
import type { ListTarget } from './ListTarget';
import type { Suggestion } from './Suggestion';
export type LinkSaved = {
    choices: Array<Suggestion>;
    link: Link;
    link_is_new: boolean;
    list: ListTarget;
    suggestion: (Suggestion | null);
};

