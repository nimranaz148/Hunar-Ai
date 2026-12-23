/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Where an entrepreneur sends a manual payment. configured=False: manual mode is off.
 */
export type PaymentAccountsResponse = {
    configured: boolean;
    account_title?: string;
    jazzcash_number?: string;
    easypaisa_number?: string;
    bank_name?: string;
    bank_iban?: string;
};

