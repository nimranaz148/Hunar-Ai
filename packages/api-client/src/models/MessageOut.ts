/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type MessageOut = {
    id: number;
    conversation_id: string;
    sender_id: (string | null);
    sender_name?: (string | null);
    body: string;
    kind: MessageOut.kind;
    created_at: string;
};
export namespace MessageOut {
    export enum kind {
        TEXT = 'text',
        SYSTEM = 'system',
    }
}

