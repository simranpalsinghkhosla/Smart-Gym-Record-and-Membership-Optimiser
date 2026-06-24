from fastapi import APIRouter, Depends, HTTPException, status
from app.routers.auth import get_current_user
from app.models.db_models import User
from app.schemas.schemas import AssistantQuery, AssistantResponse
from app.agents.orchestrator import AgentOrchestrator

router = APIRouter(prefix="/assistant", tags=["AI Business Assistant"])

# Maintain a persistent orchestrator instance
orchestrator = AgentOrchestrator()

@router.post("/chat", response_model=AssistantResponse)
def ask_ai_assistant(
    query: AssistantQuery,
    current_user: User = Depends(get_current_user)
):
    try:
        res = orchestrator.route_and_execute(query.message)
        return AssistantResponse(
            response=res.get("response", "Could not process request."),
            agent_logs=res.get("agent_logs", [])
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error in multi-agent routing: {str(e)}"
        )
