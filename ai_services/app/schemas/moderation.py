from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

from app.schemas.knowledge import KnowledgeSourceKind


ModerationCriterion = Literal[
    "harassment_and_discrimination",
    "sensitive_content",
    "privacy",
    "fraud_and_harm",
    "educational_relevance",
]
NonBlankText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
ModerationFindingValue = Literal["no_violation", "violation", "uncertain"]


class ModerationEvidence(BaseModel):
    chunk_id: NonBlankText
    source_kind: KnowledgeSourceKind
    quote: NonBlankText


class ModerationFinding(BaseModel):
    criterion_id: ModerationCriterion
    finding: ModerationFindingValue
    reason: NonBlankText
    evidence: list[ModerationEvidence]
    search_query: NonBlankText | None = None


class ModerationAssessment(BaseModel):
    findings: list[ModerationFinding]


class VerifiedModerationEvidence(ModerationEvidence):
    start_seconds: float
    end_seconds: float


class ModerationDecisionFinding(BaseModel):
    criterion_id: ModerationCriterion
    finding: ModerationFindingValue
    reason: NonBlankText
    evidence: list[VerifiedModerationEvidence]
    search_query: NonBlankText | None = None


class ModerationDecision(BaseModel):
    job_id: str
    status: Literal["pass", "flagged", "needs_review"]
    findings: list[ModerationDecisionFinding]


class ModerationResult(ModerationDecision):
    model: str
    knowledge_sha256: str
    moderated_at: datetime
