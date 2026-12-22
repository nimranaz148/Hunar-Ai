/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type BroadcastRequest = {
    audience: BroadcastRequest.audience;
    role?: ('entrepreneur' | 'mentor' | null);
    program_id?: (string | null);
    title: string;
    body: string;
};
export namespace BroadcastRequest {
    export enum audience {
        EVERYONE = 'everyone',
        ROLE = 'role',
        COHORT = 'cohort',
    }
}

