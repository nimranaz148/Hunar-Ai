/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Synthesized one-page brief for a mentor before a 1-on-1 session (PRD §10 W-005).
 */
export type MentorBriefOutput = {
    /**
     * High-level 2-3 sentence overview of the mentee, her venture, current phase, and primary challenge.
     */
    executive_summary: string;
    /**
     * Current business maturity stage (e.g., 'Foundation & Setup', 'First Sales', 'Growth & Scaling').
     */
    stage: string;
    /**
     * Primary bottlenecks, overdue tasks, or uncertainties flagged by the system or mentee.
     */
    key_blockers?: Array<string>;
    /**
     * Suggested strategic and tactical focal points for the upcoming mentoring session.
     */
    focus_areas?: Array<string>;
    /**
     * Probing questions the mentor can ask to uncover hidden blockers and guide the entrepreneur.
     */
    recommended_questions?: Array<string>;
    /**
     * Top 2-3 actionable milestones for the mentee over the next 1-2 weeks.
     */
    growth_priorities?: Array<string>;
    /**
     * Key takeaways and commitments from previous mentoring sessions.
     */
    session_notes_summary?: string;
    /**
     * Status of agreed action items between sessions.
     */
    action_items_status?: Array<string>;
    /**
     * Summary of revenue, views, or order progress since last session.
     */
    metrics_trajectory?: string;
    /**
     * Engagement and momentum evaluation for the mentor.
     */
    relationship_health_note?: string;
};

