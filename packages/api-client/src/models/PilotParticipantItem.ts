/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Participant in the active pilot cohort.
 */
export type PilotParticipantItem = {
    user_id: string;
    name: string;
    email: string;
    business_name?: (string | null);
    niche?: (string | null);
    city?: (string | null);
    stage: string;
    plan_approved?: boolean;
    posts_published?: number;
    sessions_booked?: number;
    sessions_completed?: number;
    joined_at: string;
};

