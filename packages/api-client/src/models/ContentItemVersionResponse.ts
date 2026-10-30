/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type ContentItemVersionResponse = {
    id: string;
    content_item_id: string;
    fields_json: Record<string, any>;
    source: ContentItemVersionResponse.source;
    instruction?: (string | null);
    created_at: string;
};
export namespace ContentItemVersionResponse {
    export enum source {
        USER = 'user',
        AI = 'ai',
        QA = 'qa',
    }
}

