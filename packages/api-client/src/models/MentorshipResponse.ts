/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Mentorship relationship details.
 */
export type MentorshipResponse = {
    id: string;
    mentor_id: string;
    mentor_name?: string;
    mentee_id: string;
    mentee_name?: string;
    goal?: (string | null);
    status?: MentorshipResponse.status;
    health_signal?: MentorshipResponse.health_signal;
    days_since_contact?: number;
    missed_sessions_count?: number;
    action_items_completed_count?: number;
    started_at: string;
    last_contact_at?: (string | null);
};
export namespace MentorshipResponse {
    export enum status {
        ACTIVE = 'active',
        COMPLETED = 'completed',
        PAUSED = 'paused',
        CANCELLED = 'cancelled',
    }
    export enum health_signal {
        HEALTHY = 'healthy',
        NEEDS_ATTENTION = 'needs_attention',
        AT_RISK = 'at_risk',
    }
}

