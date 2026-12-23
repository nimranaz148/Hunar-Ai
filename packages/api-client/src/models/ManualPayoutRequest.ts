/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Admin request to record payout disbursement to a mentor.
 */
export type ManualPayoutRequest = {
    /**
     * Bank / Easypaisa / JazzCash transaction ref
     */
    reference: string;
    note?: (string | null);
};

