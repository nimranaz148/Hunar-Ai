/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Payload for mentee uploading payment receipt for manual payment (v3 Phase 3).
 */
export type ReceiptUploadRequest = {
    /**
     * URL or key of uploaded receipt image
     */
    receipt_url: string;
    /**
     * Optional note or reference
     */
    note?: (string | null);
};

