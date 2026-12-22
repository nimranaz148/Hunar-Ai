/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CompetitorItem } from './CompetitorItem';
/**
 * Validation report response schema.
 */
export type ValidationReportResponse = {
    id: string;
    business_id: string;
    competitors?: Array<CompetitorItem>;
    how_to_be_better?: Array<string>;
    confidence?: ValidationReportResponse.confidence;
    demand_summary?: string;
    pricing_insight?: string;
    reasoning?: string;
    /**
     * List of factual assumptions or localized details that could not be independently verified.
     */
    what_we_could_not_verify?: Array<string>;
    /**
     * Public market sources, directories, or platforms evaluated during validation.
     */
    sources_consulted?: Array<string>;
    /**
     * Explicit explanation of why this confidence level was assigned.
     */
    confidence_explanation?: string;
    /**
     * Concerns and challenges raised by the Critic agent during the review pass.
     */
    critic_objections?: Array<string>;
    /**
     * Whether the Critic agent caused the initial confidence rating to be downgraded.
     */
    critic_verdict_changed?: boolean;
    /**
     * Who wrote it: the LLM or a rule-based fallback (template).
     */
    generated_by?: ('ai' | 'template' | null);
    created_at?: string;
    updated_at?: (string | null);
};
export namespace ValidationReportResponse {
    export enum confidence {
        LOW = 'low',
        MEDIUM = 'medium',
        HIGH = 'high',
    }
}

