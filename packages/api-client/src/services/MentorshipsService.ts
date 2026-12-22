/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { MentorshipBriefResponse } from '../models/MentorshipBriefResponse';
import type { MentorshipResponse } from '../models/MentorshipResponse';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class MentorshipsService {
    /**
     * List mentorship relationships for authenticated user
     * Retrieve all mentorship relationships for the caller.
     * @returns MentorshipResponse Successful Response
     * @throws ApiError
     */
    public static getMyMentorshipsApiV1MentorshipsGet(): CancelablePromise<Array<MentorshipResponse>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/mentorships',
        });
    }
    /**
     * Get single mentorship relationship details
     * Retrieve mentorship details including days since contact and health signal.
     * @returns MentorshipResponse Successful Response
     * @throws ApiError
     */
    public static getMentorshipByIdApiV1MentorshipsMentorshipIdGet({
        mentorshipId,
    }: {
        mentorshipId: string,
    }): CancelablePromise<MentorshipResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/mentorships/{mentorship_id}',
            path: {
                'mentorship_id': mentorshipId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Generate next-session brief via RelationshipCoach agent
     * Draft mentor's next-session brief synthesizing past notes, action items, and metrics.
     * @returns MentorshipBriefResponse Successful Response
     * @throws ApiError
     */
    public static createRelationshipCoachBriefApiV1MentorshipsMentorshipIdBriefPost({
        mentorshipId,
    }: {
        mentorshipId: string,
    }): CancelablePromise<MentorshipBriefResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/mentorships/{mentorship_id}/brief',
            path: {
                'mentorship_id': mentorshipId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Evaluate health signal and send nudges if dropped
     * Recalculate health signal and notify participants if status drops to needs_attention or at_risk.
     * @returns string Successful Response
     * @throws ApiError
     */
    public static runHealthCheckApiV1MentorshipsMentorshipIdHealthCheckPost({
        mentorshipId,
    }: {
        mentorshipId: string,
    }): CancelablePromise<Record<string, string>> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/mentorships/{mentorship_id}/health-check',
            path: {
                'mentorship_id': mentorshipId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
