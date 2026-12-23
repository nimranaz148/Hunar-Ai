/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Item in the auditable payments ledger.
 */
export type PaymentLedgerItemResponse = {
    id: number;
    booking_id: string;
    kind: string;
    amount_pkr: number;
    fee_pkr: number;
    reference?: (string | null);
    status: string;
    created_by?: (string | null);
    created_at: string;
};

