/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { PostFields } from './PostFields';
export type AcceptPostVersionRequest = {
    fields: PostFields;
    /**
     * 'ai' when accepting the proposal as is, 'user' after editing it by hand.
     */
    source: AcceptPostVersionRequest.source;
    instruction?: (string | null);
};
export namespace AcceptPostVersionRequest {
    /**
     * 'ai' when accepting the proposal as is, 'user' after editing it by hand.
     */
    export enum source {
        AI = 'ai',
        USER = 'user',
    }
}

