/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type AiEditRequest = {
    instruction: string;
    /**
     * Limit the edit to these fields; all when omitted.
     */
    fields?: (Array<'hook' | 'caption' | 'cta' | 'hashtags' | 'image_prompt'> | null);
};

