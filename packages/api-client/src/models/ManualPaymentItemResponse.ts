/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Admin summary of a booking manual payment / receipt / payout state.
 */
export type ManualPaymentItemResponse = {
    booking_id: string;
    entrepreneur_id: string;
    entrepreneur_name: string;
    mentor_id: string;
    mentor_name: string;
    service_title: string;
    amount_pkr: number;
    scheduled_at?: (string | null);
    booking_status: string;
    payment_mode: string;
    receipt_url?: (string | null);
    receipt_status: string;
    receipt_note?: (string | null);
    receipt_uploaded_at?: (string | null);
    payment_status?: (string | null);
    created_at: string;
};

