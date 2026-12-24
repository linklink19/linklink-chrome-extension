/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { Link } from './Link';
/**
 * Includes fields that cannot be edited by the user and fields that are specific to the user.
 */
export type LiliOutput = {
    bookmarked: boolean;
    created_at: string;
    description: string;
    edited_at: string;
    id: string;
    links: Array<Link>;
    n_bookmarks: number;
    n_links: number;
    name: string;
    owner: string;
    permission: LiliOutput.permission;
    permissions: Array<'owner' | 'admin' | 'edit_permissions' | 'edit' | 'view'>;
    public_access: boolean;
    unlisted: boolean;
    updated_at: string;
};
export namespace LiliOutput {
    export enum permission {
        OWNER = 'owner',
        ADMIN = 'admin',
        EDIT_PERMISSIONS = 'edit_permissions',
        EDIT = 'edit',
        VIEW = 'view',
    }
}

