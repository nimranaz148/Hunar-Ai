/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Admin update payload for a mentor verification check.
 */
export type UpdateVerificationCheckRequest = {
    status: UpdateVerificationCheckRequest.status;
    notes?: (string | null);
};
export namespace UpdateVerificationCheckRequest {
    export enum status {
        PASSED = 'passed',
        FAILED = 'failed',
        PENDING = 'pending',
    }
}

