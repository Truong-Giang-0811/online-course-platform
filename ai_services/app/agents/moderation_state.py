from typing import NotRequired, TypedDict

from app.schemas.knowledge import KnowledgeResult
from app.schemas.moderation import ModerationAssessment, ModerationDecision


class ModerationState(TypedDict):
    job_id: str
    knowledge: NotRequired[KnowledgeResult]
    assessment: NotRequired[ModerationAssessment]
    decision: NotRequired[ModerationDecision]
