/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Request payload to log an order (Task 105).
 */
export type OrderCreateRequest = {
    product_id?: (string | null);
    quantity?: number;
    amount_pkr: number;
    customer_name?: (string | null);
    customer_phone?: (string | null);
    status?: string;
};

