/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Server-computed mentor track record and tier information (Task 100, 101).
 */
export type MentorStatsResponse = {
    mentor_id: string;
    sessions_completed?: number;
    total_verified_minutes?: number;
    unique_mentees_helped?: number;
    repeat_mentee_rate?: number;
    rating?: number;
    review_count?: number;
    response_time_minutes?: number;
    on_time_rate?: number;
    no_show_rate?: number;
    cancel_rate?: number;
    tier?: string;
    tier_override?: (string | null);
    tier_override_reason?: (string | null);
    effective_tier?: string;
    suspicious_flag?: boolean;
    suspicious_reasons?: Array<string>;
    calculated_at: string;
};

