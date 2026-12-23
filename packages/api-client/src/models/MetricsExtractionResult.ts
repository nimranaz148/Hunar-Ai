/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { ExtractedMetricField } from './ExtractedMetricField';
import type { ExtractedPeriodField } from './ExtractedPeriodField';
/**
 * Structured response from vision extraction endpoint (v3 P8 Tasks 108-109).
 */
export type MetricsExtractionResult = {
    platform?: string;
    period_start?: ExtractedPeriodField;
    period_end?: ExtractedPeriodField;
    views?: ExtractedMetricField;
    reach?: ExtractedMetricField;
    likes?: ExtractedMetricField;
    comments?: ExtractedMetricField;
    shares?: ExtractedMetricField;
    saves?: ExtractedMetricField;
    follower_delta?: ExtractedMetricField;
    overall_confidence?: number;
    screenshot_url: string;
    requires_confirmation?: boolean;
};

