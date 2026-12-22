"""Idea Validator Agent: Researches demand, competition, and feasibility (PRD §36.12)."""

import logging
from typing import Literal

from agents import Agent, ModelSettings, Runner, Tool
from pydantic import BaseModel, Field

from app.agents.config import agent_config
from app.agents.llm import get_model
from app.agents.source import mark_template
from app.agents.tools import web_search_market
from app.schemas.validation import CompetitorItem

logger = logging.getLogger(__name__)


class ValidatorAgentResult(BaseModel):
    """Structured output returned by the Idea Validator Agent."""

    competitors: list[CompetitorItem] = Field(
        description="2-4 identified local/online competitors with analysis of strengths and gaps to exploit.",
    )
    how_to_be_better: list[str] = Field(
        description="3-5 concrete, actionable differentiators for the entrepreneur to stand out.",
    )
    confidence: Literal["low", "medium", "high"] = Field(
        description="Feasibility & demand confidence rating (low, medium, high).",
    )
    demand_summary: str = Field(
        description="Executive summary of market demand in the user's city and niche.",
    )
    pricing_insight: str = Field(
        description="Pricing benchmarks and margin recommendations for this locality.",
    )
    reasoning: str = Field(
        description="Detailed strategic rationale explaining the rating and analysis.",
    )
    what_we_could_not_verify: list[str] = Field(
        default_factory=list,
        description="Specific local facts or assumptions that could not be independently verified.",
    )
    sources_consulted: list[str] = Field(
        default_factory=list,
        description="Public market sources, directories, or platforms evaluated.",
    )
    confidence_explanation: str = Field(
        default="",
        description="Transparent breakdown of why this confidence level was assigned.",
    )
    critic_objections: list[str] = Field(
        default_factory=list,
        description="Challenges and risks flagged by the one-shot Critic agent.",
    )
    critic_verdict_changed: bool = Field(
        default=False,
        description="Whether the Critic agent downgraded the confidence rating.",
    )


class CriticAgentResult(BaseModel):
    """Structured challenge output from the one-shot Critic agent (v3 Phase 9 Task 112)."""

    objections: list[str] = Field(
        description="2-3 critical risks, hidden costs, or unverified assumptions in the validation.",
    )
    should_downgrade_confidence: bool = Field(
        default=False,
        description="True if the Validator's confidence rating is excessively optimistic.",
    )
    rationale: str = Field(
        default="",
        description="Explanation of why confidence should or should not be downgraded.",
    )


def build_validator_tools() -> list[Tool]:
    """Tools the Validator may call: live web search (Tavily) for real competitors."""
    return [web_search_market]


VALIDATOR_SYSTEM_PROMPT = """You are Hunar's Idea Validator Agent, an expert market research analyst
specializing in Pakistani micro-businesses, home ventures, and women-led enterprises.
Your goal is to evaluate the entrepreneur's business idea, analyze competitors in her city/area,
assess market demand, and provide strategic recommendations.

Rules:
1. Provide 2 to 4 realistic or researched competitors in the specific city/area (e.g. Karachi, Lahore, Islamabad).
2. For each competitor, state clearly:
   - name: Business name
   - what_they_do_well: Strengths or popularity factors
   - gap_we_can_exploit: Specific weakness or under-served need (e.g. slow response, poor packaging, lack of customized sizes, high delivery fee)
   - source_url: A realistic website, Instagram handle link, or Facebook profile link (e.g. 'https://instagram.com/local_bakes')
3. 'how_to_be_better': 3 to 5 clear, actionable advice points in Roman Urdu or English.
4. 'confidence':
   - 'high': High localized demand, reasonable startup budget, strong unique angle.
   - 'medium': Good demand but competitive market; needs distinct branding.
   - 'low': Oversaturated niche with weak differentiation or insufficient budget.
5. 'demand_summary': Assessment of consumer interest and purchasing power in that city/locality.
6. 'pricing_insight': Practical pricing benchmark in PKR.
7. 'reasoning': Analytical explanation tying budget, hours, and market factors together.
8. 'what_we_could_not_verify': 2-3 specific hyper-local assumptions or data points that could not be independently verified (e.g. neighborhood footfall, local supplier reliability, seasonal wholesale price changes).
9. 'sources_consulted': 2-4 public directories, benchmark indices, or platforms evaluated (e.g. 'Foodpanda home baker listings', 'Instagram competitor profiles in Lahore', 'Daraz seller pricing').
10. 'confidence_explanation': Explicit explanation of why this rating was chosen; never state confidence without explaining the factual basis.
11. Call the web_search_market tool (competitors in her city, then local demand) BEFORE answering.
   Use only competitors and source_url values that appear in tool results. If search returns
   nothing, say so in 'reasoning', use fewer competitors, leave source_url empty and set
   confidence to 'low'. Never invent a business or URL.
"""

CRITIC_SYSTEM_PROMPT = """You are Hunar's Critic Agent, an adversarial quality gate that challenges
the Idea Validator's assessment for Pakistani micro-businesses before the entrepreneur sees it.
Your role:
1. Uncover 2 to 3 genuine risks, hidden costs, or unverified assumptions in the proposed validation.
   Focus on Pakistan-specific realities: cash-on-delivery refusal rates, supplier minimum order quantities,
   courier handling damages, perishable ingredient waste, or oversaturation in urban areas.
2. Decide if the Validator's confidence rating is overly optimistic given the budget and hours.
   If budget is tight (under PKR 20,000) or market is heavily saturated without strong defensibility,
   set should_downgrade_confidence=True and explain why.
3. Be concise, rigorous, and commercially candid.
"""


def _rule_based_fallback_validation(
    business_name: str,
    niche: str,
    city: str,
    budget_pkr: int,
    products_summary: str = "",
) -> ValidatorAgentResult:
    """Deterministic fallback analysis when LLM API key is not configured or in testing environments."""
    niche_clean = niche.lower()
    city_cap = city.capitalize() if city else "Karachi"

    if any(
        w in niche_clean
        for w in (
            "food",
            "bake",
            "baking",
            "cake",
            "dessert",
            "snack",
            "mithas",
            "kitchen",
            "cookie",
        )
    ):
        competitors = [
            CompetitorItem(
                name=f"{city_cap} Home Delights",
                what_they_do_well="Strong presence on Foodpanda and active WhatsApp broadcast list.",
                gap_we_can_exploit="High minimum order value and generic packaging; lack personalized celebration notes.",
                source_url=f"https://instagram.com/{city_cap.lower()}_homedelights",
            ),
            CompetitorItem(
                name="Sweet Cravings Bakery",
                what_they_do_well="High-end fondant customized cakes with large Instagram following.",
                gap_we_can_exploit="Requires 3-day advance notice; premium pricing excludes daily casual dessert cravings.",
                source_url="https://instagram.com/sweetcravings_pk",
            ),
            CompetitorItem(
                name="Bakeology Studio",
                what_they_do_well="Good photo aesthetics and reels showcasing baking process.",
                gap_we_can_exploit="Inconsistent delivery timings and delayed replies to direct messages (DMs).",
                source_url="https://facebook.com/bakeology_studio",
            ),
        ]
        how_to_be_better = [
            "Offer miniature / Bento trial cakes (PKR 800 - 1,200) to lower trial barrier for first-time customers.",
            "Guarantee 2-hour instant response time on WhatsApp Business for ordering convenience.",
            "Use signature branded packaging with handwritten thank-you cards for unboxing social proof.",
            "Introduce bundle deals for birthdays and weekend family dinners.",
        ]
        confidence: Literal["low", "medium", "high"] = "high" if budget_pkr >= 15000 else "medium"
        demand_summary = f"Strong year-round demand for freshly baked home treats in {city_cap}. High consumer trust in hygienic home kitchens."
        pricing_insight = "Average home-baker gross margin is 45-60%. Standard Bento cakes sell for PKR 1,000 - 1,500; premium 2lb cakes for PKR 2,200 - 3,500."
        reasoning = f"{business_name} has a viable runway with PKR {budget_pkr:,} budget. With quick customer service and fresh ingredients, you can build a loyal repeat client base."
        what_we_could_not_verify = [
            f"Exact daily footfall and residential density in the entrepreneur's immediate neighborhood in {city_cap}.",
            "Wholesale dairy and butter price fluctuations across local wholesale mandis in the current quarter.",
            "Specific bike rider delivery reliability for delicate cream cakes during peak afternoon heat.",
        ]
        sources_consulted = [
            f"Foodpanda home-chef benchmark listings for {city_cap}",
            f"Public Instagram home bakery directories (#{city_cap}Bakes, #PakistanBakers)",
            "Local wholesale packaging vendor catalog price indices",
        ]
        confidence_explanation = (
            f"Assigned '{confidence}' based on high repeat-order frequency for celebration baked goods in urban Pakistan, "
            f"cross-referenced against an initial startup budget of PKR {budget_pkr:,}."
        )

    elif any(
        w in niche_clean
        for w in (
            "fashion",
            "stitching",
            "pret",
            "tailor",
            "silai",
            "wear",
            "suit",
            "embroidery",
            "abaya",
            "kurta",
        )
    ):
        competitors = [
            CompetitorItem(
                name="Libas Pret & Stitching",
                what_they_do_well="Experienced tailoring and quick turnaround for standard sizes.",
                gap_we_can_exploit="Limited trendy cut options for young working women; plain finishing.",
                source_url=f"https://instagram.com/libas_pret_{city_cap.lower()}",
            ),
            CompetitorItem(
                name="Zari & Thread Studio",
                what_they_do_well="Hand embroidery detailing and wedding wear aesthetics.",
                gap_we_can_exploit="Expensive pricing and long waiting queues during festive seasons.",
                source_url="https://instagram.com/zari_thread_pk",
            ),
        ]
        how_to_be_better = [
            "Provide video previews of fabric drape and exact stitch measurements before final dispatch.",
            "Offer home pickup & doorstep measurement consultation in nearby residential blocks.",
            "Maintain a ready-to-wear casual pret capsule collection in standard sizes (S/M/L).",
        ]
        confidence = "medium"
        demand_summary = (
            f"High demand for customized festive wear and everyday cotton pret in {city_cap}."
        )
        pricing_insight = "Standard stitching services PKR 1,200 - 2,500 per suit; customized pret PKR 3,500 - 7,000."
        reasoning = f"Fashion is competitive in {city_cap} but high retention can be achieved through consistent size fit and reliable timelines."
        what_we_could_not_verify = [
            "Direct fabric quality and shrinkage rates from local wholesale cloth markets.",
            "Turnaround times of independent tailors during seasonal wedding and festival peaks.",
        ]
        sources_consulted = [
            "Public retail pricing across Pakistani pret brands (Khaadi, Generation, Zellbury)",
            "Local tailoring and embroidery labor rate benchmarks in Punjab/Sindh",
        ]
        confidence_explanation = (
            f"Assigned '{confidence}' due to strong cultural demand for custom stitching, "
            "moderated by intense price competition from unstitched lawn brands."
        )

    else:
        competitors = [
            CompetitorItem(
                name=f"{city_cap} Artisan Collective",
                what_they_do_well="Established brand awareness and participation in local pop-up markets.",
                gap_we_can_exploit="High pricing and lack of customized personal customer support.",
                source_url=f"https://facebook.com/{city_cap.lower()}_artisans",
            ),
            CompetitorItem(
                name="Modern Home Hub",
                what_they_do_well="Diverse product catalog and digital marketing.",
                gap_we_can_exploit="Mass-produced items lacking unique handcrafted quality and story.",
                source_url="https://instagram.com/modernhome_hub",
            ),
        ]
        how_to_be_better = [
            "Emphasize the artisan story and handcrafted origin in every social media reel.",
            "Partner with local delivery riders for secure, cash-on-delivery same-day dispatch.",
            "Offer customized personalized orders for gifting and corporate packages.",
        ]
        confidence = "medium"
        demand_summary = (
            f"Growing consumer interest in locally sourced, homegrown products in {city_cap}."
        )
        pricing_insight = "Typical localized offerings retail between PKR 800 and PKR 3,500. Aim for a minimum 40% margin to cover delivery, packaging, and platform ad costs."
        reasoning = f"The {niche} niche offers solid potential for {business_name} if targeted at specific affluent neighborhoods in {city_cap}."
        what_we_could_not_verify = [
            "Regional courier damage rates and transit handling for fragile handcrafted items.",
            "Hyper-local consumer willingness-to-pay outside primary metropolitan hubs.",
        ]
        sources_consulted = [
            "Daraz handmade and home decor category benchmarks",
            f"Local Facebook community groups and artisan craft bazaars in {city_cap}",
        ]
        confidence_explanation = (
            f"Assigned '{confidence}' reflecting solid niche appeal for handmade crafts, "
            "tempered by social media marketing effort needed to reach target buyers."
        )

    return ValidatorAgentResult(
        competitors=competitors,
        how_to_be_better=how_to_be_better,
        confidence=confidence,
        demand_summary=demand_summary,
        pricing_insight=pricing_insight,
        reasoning=reasoning,
        what_we_could_not_verify=what_we_could_not_verify,
        sources_consulted=sources_consulted,
        confidence_explanation=confidence_explanation,
    )


async def run_critic_agent(
    val_result: ValidatorAgentResult,
    business_name: str,
    niche: str,
    city: str,
    budget_pkr: int,
    hours_per_week: int = 20,
) -> ValidatorAgentResult:
    """One-shot adversarial Critic agent pass challenging the Validator (v3 Phase 9 Task 112)."""
    is_mock_key = agent_config.api_key in ("missing-key-for-test", "test-key-not-for-live")
    if not agent_config.api_key or is_mock_key:
        # Deterministic Critic challenge pass
        niche_clean = niche.lower()
        objections: list[str] = []
        should_downgrade = False

        if "food" in niche_clean or "bake" in niche_clean:
            objections = [
                "Perishable ingredients spoil rapidly; without 5+ guaranteed weekly orders, ingredient costs can exceed 50% of budget.",
                "Standard bike riders often damage delicate cakes, requiring expensive dedicated rider booking.",
                "Customized cake boxes require wholesale orders of 50+ units, locking up startup cash.",
            ]
            if val_result.confidence == "high" and budget_pkr < 20000:
                should_downgrade = True
            elif val_result.confidence == "medium" and budget_pkr < 12000:
                should_downgrade = True
        elif "fashion" in niche_clean or "stitching" in niche_clean or "tailor" in niche_clean:
            objections = [
                "Fabric shrinkage and tailor delivery delays during wedding/Eid seasons create high cancellation risk.",
                "Purchasing unstitched fabrics upfront without 50% advance deposit drains working capital.",
                "Alteration disputes can eliminate the profit margin on individual orders.",
            ]
            if val_result.confidence == "high" and budget_pkr < 18000:
                should_downgrade = True
            elif val_result.confidence == "medium" and budget_pkr < 10000:
                should_downgrade = True
        else:
            objections = [
                f"Customer acquisition on social media requires 10-15 hours/week of content creation, which may exceed your {hours_per_week} available hours.",
                "Cash-on-delivery (COD) refusal rate in Pakistan averages 15-20% for non-essential goods.",
                "Local delivery courier fees (PKR 250-400) reduce competitiveness against walk-in market shops.",
            ]
            if val_result.confidence == "high" and budget_pkr < 15000:
                should_downgrade = True
            elif val_result.confidence == "medium" and budget_pkr < 10000:
                should_downgrade = True

        val_result.critic_objections = objections
        if should_downgrade:
            val_result.confidence = "medium" if val_result.confidence == "high" else "low"
            val_result.critic_verdict_changed = True
            val_result.confidence_explanation = (
                f"[Critic Review: Confidence adjusted to {val_result.confidence} due to working capital constraints.] "
                + val_result.confidence_explanation
            )
        return val_result

    # Live LLM Critic pass (strictly capped at 1 extra request; no multi-agent debate)
    try:
        model = get_model()
        agent = Agent(
            name="ValidationCritic",
            instructions=CRITIC_SYSTEM_PROMPT,
            model=model,
            output_type=CriticAgentResult,
        )
        prompt = (
            f"Review this validation for '{business_name}' ({niche}) in {city}, Pakistan:\n"
            f"Budget: PKR {budget_pkr:,}, Weekly Hours: {hours_per_week}.\n"
            f"Validator Confidence: {val_result.confidence}.\n"
            f"Demand Summary: {val_result.demand_summary}\n"
            f"Pricing Insight: {val_result.pricing_insight}\n"
            f"Reasoning: {val_result.reasoning}\n\n"
            "Challenge this evaluation. Identify 2-3 genuine risks and determine if confidence should be downgraded."
        )
        critic_res = await Runner.run(agent, prompt)
        if isinstance(critic_res.final_output, CriticAgentResult):
            out = critic_res.final_output
            val_result.critic_objections = out.objections
            if out.should_downgrade_confidence:
                if val_result.confidence == "high":
                    val_result.confidence = "medium"
                    val_result.critic_verdict_changed = True
                elif val_result.confidence == "medium" and budget_pkr < 12000:
                    val_result.confidence = "low"
                    val_result.critic_verdict_changed = True
                if val_result.critic_verdict_changed:
                    val_result.confidence_explanation = (
                        f"[Critic Review: {out.rationale or 'Confidence adjusted due to commercial risks.'}] "
                        + val_result.confidence_explanation
                    )
    except Exception as exc:
        logger.warning("Critic agent call failed (%s); retaining initial verdict.", exc)
    return val_result


async def run_validator_agent(
    business_name: str,
    niche: str,
    city: str,
    area: str | None,
    budget_pkr: int,
    hours_per_week: int,
    target_customer: str | None,
    products_summary: str = "",
) -> ValidatorAgentResult:
    """Run Idea Validator Agent using Gemini model with rule-based fallback, followed by Critic agent challenge."""
    is_mock_key = agent_config.api_key in ("missing-key-for-test", "test-key-not-for-live")
    if not agent_config.api_key or is_mock_key:
        logger.info("No GEMINI_API_KEY found; using rule-based validator fallback.")
        mark_template()
        raw_result = _rule_based_fallback_validation(
            business_name=business_name,
            niche=niche,
            city=city,
            budget_pkr=budget_pkr,
            products_summary=products_summary,
        )
        return await run_critic_agent(
            val_result=raw_result,
            business_name=business_name,
            niche=niche,
            city=city,
            budget_pkr=budget_pkr,
            hours_per_week=hours_per_week,
        )

    prompt = f"""
    Evaluate the following business idea in Pakistan:
    - Business Name: {business_name}
    - Niche / Industry: {niche}
    - City: {city} (Area: {area or "Not specified"})
    - Startup Monthly Budget: PKR {budget_pkr:,}
    - Weekly Hours Available: {hours_per_week} hours/week
    - Target Customer Persona: {target_customer or "General local market"}
    - Products / Offerings: {products_summary or "Core items in niche"}

    Provide a realistic competitor teardown, strategic differentiators, market demand summary, and feasibility rating.
    """

    try:
        model = get_model()
        agent = Agent(
            name="IdeaValidator",
            instructions=VALIDATOR_SYSTEM_PROMPT,
            model=model,
            tools=build_validator_tools(),
            model_settings=ModelSettings(tool_choice="required"),
            output_type=ValidatorAgentResult,
        )

        result = await Runner.run(agent, prompt)
        if isinstance(result.final_output, ValidatorAgentResult):
            return await run_critic_agent(
                val_result=result.final_output,
                business_name=business_name,
                niche=niche,
                city=city,
                budget_pkr=budget_pkr,
                hours_per_week=hours_per_week,
            )

        logger.warning("Validator output was not ValidatorAgentResult; using rule fallback.")
        mark_template()
        raw_result = _rule_based_fallback_validation(
            business_name=business_name,
            niche=niche,
            city=city,
            budget_pkr=budget_pkr,
            products_summary=products_summary,
        )
        return await run_critic_agent(
            val_result=raw_result,
            business_name=business_name,
            niche=niche,
            city=city,
            budget_pkr=budget_pkr,
            hours_per_week=hours_per_week,
        )

    except Exception as e:
        logger.error("Validator Agent failed (%s); using fallback.", e)
        mark_template()
        raw_result = _rule_based_fallback_validation(
            business_name=business_name,
            niche=niche,
            city=city,
            budget_pkr=budget_pkr,
            products_summary=products_summary,
        )
        return await run_critic_agent(
            val_result=raw_result,
            business_name=business_name,
            niche=niche,
            city=city,
            budget_pkr=budget_pkr,
            hours_per_week=hours_per_week,
        )
