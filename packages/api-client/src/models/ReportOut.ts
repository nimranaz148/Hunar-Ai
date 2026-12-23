/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type ReportOut = {
    id: string;
    conversation_id: string;
    message_id: (number | null);
    reporter_id: (string | null);
    reporter_name?: (string | null);
    reported_message?: (string | null);
    reason: string;
    status: ReportOut.status;
    resolution?: ('warned' | 'suspended' | 'dismissed' | null);
    resolution_note?: (string | null);
    created_at: string;
    resolved_at?: (string | null);
};
export namespace ReportOut {
    export enum status {
        OPEN = 'open',
        RESOLVED = 'resolved',
    }
}

