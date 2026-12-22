/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Payload for client-side crash/error telemetry (v3 Phase 5 Task 98).
 */
export type ClientErrorCreateRequest = {
    /**
     * Error message
     */
    message: string;
    /**
     * Component stack trace
     */
    stack?: (string | null);
    /**
     * Page URL where error occurred
     */
    url: string;
    /**
     * Browser user agent
     */
    user_agent?: (string | null);
};

