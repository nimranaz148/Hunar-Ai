/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { PostFields } from './PostFields';
/**
 * A proposal only: nothing is saved until she accepts it.
 */
export type AiEditProposalResponse = {
    before: PostFields;
    after: PostFields;
    /**
     * What Content QA changed.
     */
    qa_notes?: Array<string>;
    generated_by: AiEditProposalResponse.generated_by;
    remaining_runs: number;
    daily_limit: number;
};
export namespace AiEditProposalResponse {
    export enum generated_by {
        AI = 'ai',
        TEMPLATE = 'template',
    }
}

