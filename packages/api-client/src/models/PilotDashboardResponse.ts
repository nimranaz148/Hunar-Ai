/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { PilotParticipantItem } from './PilotParticipantItem';
/**
 * Comprehensive pilot cohort metrics and conversion funnel.
 */
export type PilotDashboardResponse = {
    program_id?: (string | null);
    program_name?: string;
    invite_code?: string;
    total_signed_up: number;
    plan_approved_count: number;
    first_post_count: number;
    first_session_booked_count: number;
    first_session_completed_count: number;
    total_messages_sent: number;
    support_chats_opened: number;
    error_count: number;
    feedback_count: number;
    avg_feedback_rating: number;
    participants: Array<PilotParticipantItem>;
};

