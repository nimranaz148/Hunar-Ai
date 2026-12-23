/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Order item response (Task 105).
 */
export type OrderResponse = {
    id: string;
    business_id: string;
    product_id?: (string | null);
    product_name?: (string | null);
    quantity: number;
    amount_pkr: number;
    status: string;
    source: string;
    customer_name?: (string | null);
    customer_phone?: (string | null);
    confirm_token?: (string | null);
    confirmation_url?: (string | null);
    token_expires_at?: (string | null);
    confirmed_at?: (string | null);
    rating?: (number | null);
    feedback_text?: (string | null);
    created_at: string;
    updated_at?: (string | null);
};

