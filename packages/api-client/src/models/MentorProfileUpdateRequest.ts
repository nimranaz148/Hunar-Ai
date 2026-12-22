/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Payload for updating own mentor profile (PRD §5 F-021, §13.2).
 */
export type MentorProfileUpdateRequest = {
    city?: (string | null);
    bio?: (string | null);
    niches?: (Array<string> | null);
    languages?: (Array<string> | null);
    avatar_url?: (string | null);
    years_of_experience?: (number | null);
    outcome_statement?: (string | null);
    intro_video_url?: (string | null);
    portfolio_links?: (Array<string> | null);
};

