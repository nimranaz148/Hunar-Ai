/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { MentorVerificationCheckItem } from './MentorVerificationCheckItem';
/**
 * Admin summary of a pending mentor application (F-030 / PRD §10 W-006).
 */
export type PendingMentorApplicationItem = {
    id: string;
    user_id: string;
    name: string;
    email: string;
    city: string;
    bio: string;
    niches: Array<string>;
    languages: Array<string>;
    avatar_url?: (string | null);
    user_status: string;
    mentor_status: string;
    years_of_experience?: (number | null);
    outcome_statement?: (string | null);
    intro_video_url?: (string | null);
    portfolio_links?: Array<string>;
    checks?: Array<MentorVerificationCheckItem>;
    created_at: string;
};

