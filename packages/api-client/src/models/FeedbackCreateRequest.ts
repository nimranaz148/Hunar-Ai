/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Payload for submitting participant feedback (v3 Phase 5 Task 97).
 */
export type FeedbackCreateRequest = {
    /**
     * Feedback context: post-session, Day 7 prompt, or general app feedback
     */
    context?: FeedbackCreateRequest.context;
    /**
     * Optional booking ID associated with session feedback
     */
    booking_id?: (string | null);
    /**
     * Rating from 1 (poor) to 5 (excellent)
     */
    rating?: (number | null);
    /**
     * Participant's written feedback or suggestions
     */
    text?: (string | null);
};
export namespace FeedbackCreateRequest {
    /**
     * Feedback context: post-session, Day 7 prompt, or general app feedback
     */
    export enum context {
        SESSION = 'session',
        DAY_7 = 'day_7',
        GENERAL = 'general',
    }
}

