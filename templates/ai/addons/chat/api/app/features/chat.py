import os

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(tags=["chat"])


class Message(BaseModel):
    role: str
    content: str


class ChatIn(BaseModel):
    messages: list[Message]


@router.post("/api/chat")
async def chat(body: ChatIn):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise HTTPException(503, "ANTHROPIC_API_KEY is not set. Add it to .env and redeploy.")
    payload = {
        "model": os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-5-5"),
        "max_tokens": 1024,
        "messages": [m.model_dump() for m in body.messages],
    }
    async with httpx.AsyncClient(timeout=90) as client:
        r = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={"x-api-key": key, "anthropic-version": "2023-06-01"},
            json=payload,
        )
    if r.status_code != 200:
        raise HTTPException(502, f"Claude API error {r.status_code}: {r.text[:300]}")
    return {"reply": "".join(b.get("text", "") for b in r.json().get("content", []))}
