/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Server-computed founder record for entrepreneurs (Task 100).
 */
export type FounderStatsResponse = {
    entrepreneur_id: string;
    plan_approved?: boolean;
    posts_published?: number;
    active_day_streak?: number;
    sessions_attended?: number;
    verified_session_minutes?: number;
    confirmed_orders_count?: number;
    share_with_mentor?: boolean;
    calculated_at: string;
};

