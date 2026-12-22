/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { MessageOut } from './MessageOut';
export type MessagePage = {
    items: Array<MessageOut>;
    /**
     * Pass as ?before= to load older messages; null when none are left.
     */
    next_before?: (number | null);
};

