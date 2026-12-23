/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Status of an individual verification check for a mentor (Hunar v3 Phase 3).
 */
export type MentorVerificationCheckItem = {
    check_key: string;
    status: MentorVerificationCheckItem.status;
    notes?: (string | null);
    verified_by?: (string | null);
    verified_at?: (string | null);
};
export namespace MentorVerificationCheckItem {
    export enum status {
        PASSED = 'passed',
        FAILED = 'failed',
        PENDING = 'pending',
    }
}

