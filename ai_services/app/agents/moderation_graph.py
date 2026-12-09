import asyncio

from langgraph.graph import END, START, StateGraph

from app.agents.moderation_state import ModerationState
from app.schemas.knowledge import KnowledgeResult
from app.schemas.moderation import ModerationAssessment, ModerationDecision
from app.services import extraction_pipeline, moderation_service


async def load_knowledge(state: ModerationState) -> dict[str, KnowledgeResult]:
    knowledge = await asyncio.to_thread(extraction_pipeline.get_knowledge, state["job_id"])
    return {"knowledge": knowledge}


async def assess_content(state: ModerationState) -> dict[str, ModerationAssessment]:
    assessment = await moderation_service.assess_moderation(state["knowledge"])
    return {"assessment": assessment}


def verify_evidence(state: ModerationState) -> dict[str, ModerationDecision]:
    decision = moderation_service.decide_moderation(state["knowledge"], state["assessment"])
    return {"decision": decision}


builder = StateGraph(ModerationState)
builder.add_node("load_knowledge", load_knowledge)
builder.add_node("assess_content", assess_content)
builder.add_node("verify_evidence", verify_evidence)

builder.add_edge(START, "load_knowledge")
builder.add_edge("load_knowledge", "assess_content")
builder.add_edge("assess_content", "verify_evidence")
builder.add_edge("verify_evidence", END)

moderation_graph = builder.compile()
