from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.knowledge import KnowledgeSource


Question = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


class LearningChatRequest(BaseModel):
    question: Question
    previous_questions: list[Question] = Field(default_factory=list, max_length=2)


class LearningChatPreparing(BaseModel):
    status: Literal["preparing"] = "preparing"


class LearningCitation(KnowledgeSource):
    chunk_id: str


class LearningChatAnswer(BaseModel):
    status: Literal["answered", "insufficient_context"]
    answer: str
    citations: list[LearningCitation] = Field(default_factory=list)
