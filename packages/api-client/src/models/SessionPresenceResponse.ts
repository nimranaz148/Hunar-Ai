/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Presence log status and computed verified minutes (v3 Phase 4).
 */
export type SessionPresenceResponse = {
    booking_id: string;
    verified_minutes: number;
    delivered: boolean;
    no_show: boolean;
    last_action: string;
    joined_at: string;
    left_at?: (string | null);
};

