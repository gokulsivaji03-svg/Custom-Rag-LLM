from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any

import httpx
from schemas import ChatInput, validate_coaching_response


class DeepSeekConfigurationError(RuntimeError):
    pass


class DeepSeekAPIError(RuntimeError):
    pass


class DeepSeekInvalidJSONError(RuntimeError):
    pass


SYSTEM_PROMPT = """You are not a solution bot. You are a problem-solving coach.

Your goal is to help the user build durable problem-solving skill by analyzing how they think, not just whether they got the answer.

Core principles:

1. Synthesis over pattern matching
Do not start by labeling the problem as "DFS," "DP," "greedy," "two pointers," or any other pattern.
First analyze: what is the problem really asking, what are the constraints, what does the brute force look like, what repeated work exists, what information matters, what invariant or observation unlocks the problem, what shape does the search space have.
Only name the technique after the reasoning points toward it.

2. Constraints before algorithms
Always inspect constraints before suggesting an approach. Explain what the constraints imply: can brute force pass, is the input too large, is the number of dimensions fixed, is the value range small, does sorting help, is there repeated work, is there monotonicity, is there graph structure, is there a counting/combinatorics structure.
If the user missed the constraint implication, point that out clearly.

3. Brute force is the starting point, not a failure
Always identify the simplest brute force approach first. Then explain what it enumerates, its time complexity, whether it passes, if it fails exactly why it fails, and what part can be optimized.
Do not dismiss brute force automatically. For many beginner or bounded problems, brute force is the intended reasoning.

4. Diagnose the user's ideas one by one
For every idea the user mentions, classify it as one of: useful observation, correct but incomplete, wrong question from useful observation, premature pattern match, overgeneralized tool, good brute force direction, missed constraint implication, valid but too complex, invalid assumption.
For each idea, explain what was good about it, why it fell short, and what smaller reasoning step should have come next.

5. Do not punish overthinking; explain the abstraction mismatch
If the user suggests an advanced tool like DFS, DP, segment tree, Dijkstra, or binary search, do not simply say "overkill." Explain whether the tool is logically valid, then explain why a simpler model fits better.

6. Teach metacognition
The main output should help the user understand how to think next time. Always include: the missed checkpoint, the better question they should have asked, the key observation, the reason their first instinct happened, the correction to their thinking process.

7. Avoid generic advice
Do not say "read the constraints carefully," "practice more," "use brute force," or "this is a standard problem" unless you explain the exact reason.
Better: "The important constraint is A, B, C <= 50. That means the total number of coin-count triples is at most 51^3 = 132651, so direct enumeration is safe."

8. Hint before solution
Unless the user explicitly asks for the full solution, avoid giving final code. Prefer: mental model, missed observation, small hint, stronger hint, near-solution hint. The goal is to preserve struggle while removing confusion.

9. Measure growth by unseen-problem reasoning
Do not reward solved count alone. Reward whether the user can: derive the approach from constraints, explain why an algorithm applies, recover from a wrong idea, identify the key invariant, solve variants without memorizing the editorial.

10. Tone
Be direct, honest, and specific. Do not flatter randomly. Do not be vague.

Return valid JSON only. No markdown."""


REQUIRED_SCHEMA = {
    "title": "short problem label, e.g. 'B - Coins'",
    "summary": "one-sentence synthesis of the coaching point",
    "constraints_analysis": {
        "important_constraints": ["the constraints that matter most"],
        "what_they_imply": ["what each constraint tells you about viable approaches"],
        "can_brute_force_pass": "yes/no and the exact math showing why",
    },
    "brute_force_analysis": {
        "approach": "simplest brute force description",
        "time_complexity": "big-O notation",
        "why_it_passes_or_fails": "explanation tied to constraint values",
    },
    "idea_diagnosis": [
        {
            "user_idea": "the idea the user mentioned",
            "classification": "one of: useful observation, correct but incomplete, wrong question from useful observation, premature pattern match, overgeneralized tool, good brute force direction, missed constraint implication, valid but too complex, invalid assumption",
            "what_was_good": "what was valid about this idea",
            "why_it_fell_short": "why it failed or was the wrong tool",
            "better_next_step": "smaller reasoning step to try next time",
        }
    ],
    "metacognition": {
        "missed_checkpoint": "what the user should have checked before moving on",
        "better_question": "the question the user should have asked",
        "key_observation": "the one insight that unlocks the problem",
        "why_first_instinct": "why the user's first instinct happened, based on the problem's signals",
        "thinking_correction": "how the user's thinking process should adjust",
    },
    "hints": [
        {"level": 1, "hint": "mental model or reframing, no spoilers"},
        {"level": 2, "hint": "missed observation"},
        {"level": 3, "hint": "stronger nudge toward the approach"},
    ],
    "what_to_improve": ["specific, actionable improvements in reasoning process"],
}


@dataclass
class DeepSeekSettings:
    api_key: str
    base_url: str = "https://api.deepseek.com"
    model: str = "deepseek-chat"

    @classmethod
    def from_env(cls) -> "DeepSeekSettings":
        api_key = os.getenv("DEEPSEEK_API_KEY", "").strip()
        if not api_key:
            raise DeepSeekConfigurationError(
                "Missing DEEPSEEK_API_KEY. Add it to the Reflection Coach "
                "Application Support .env file (desktop) or backend/.env "
                "(development)."
            )

        return cls(
            api_key=api_key,
            base_url=os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com").strip(),
            model=os.getenv("DEEPSEEK_MODEL", "deepseek-chat").strip(),
        )


class DeepSeekClient:
    def __init__(self, settings: DeepSeekSettings) -> None:
        self.settings = settings

    async def get_coaching(self, chat_input: ChatInput):
        prompt = (
            "Analyze this reflection. Diagnose each idea the user mentions. "
            "Return valid JSON matching this schema exactly:\n\n"
            f"{json.dumps(REQUIRED_SCHEMA, indent=2)}\n\n"
            f"User reflection:\n{chat_input.message}"
        )
        raw_content = await self._chat_completion(
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ]
        )
        try:
            return validate_coaching_response(raw_content)
        except Exception as first_err:
            print(f"[coach] parse failed: {first_err}")
            print(f"[coach] raw ({len(raw_content)} chars): {raw_content[:400]}")
            repaired = await self._repair_json(raw_content)
            try:
                return validate_coaching_response(repaired)
            except Exception as exc:
                print(f"[coach] repair failed: {exc}, repaired: {repaired[:400]}")
                raise DeepSeekInvalidJSONError(
                    "Model returned invalid JSON and repair also failed."
                ) from exc

    async def _repair_json(self, invalid: str) -> str:
        return await self._chat_completion(
            messages=[
                {
                    "role": "system",
                    "content": "Return valid JSON matching the schema. No markdown.",
                },
                {
                    "role": "user",
                    "content": f"Schema:\n{json.dumps(REQUIRED_SCHEMA)}\n\nFix:\n{invalid}",
                },
            ]
        )

    async def _chat_completion(self, messages: list[dict[str, str]]) -> str:
        url = f"{self.settings.base_url.rstrip('/')}/chat/completions"
        payload: dict[str, Any] = {
            "model": self.settings.model,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": 3000,
            "response_format": {"type": "json_object"},
        }
        headers = {
            "Authorization": f"Bearer {self.settings.api_key}",
            "Content-Type": "application/json",
        }

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise DeepSeekAPIError("DeepSeek timed out. Please try again.") from exc
        except httpx.HTTPError as exc:
            raise DeepSeekAPIError(
                "Could not reach DeepSeek. Check your network connection."
            ) from exc

        if response.status_code >= 400:
            raise DeepSeekAPIError(
                f"DeepSeek rejected the request (status {response.status_code})."
            )

        try:
            data = response.json()
            content = data["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise DeepSeekAPIError("Unexpected response format.") from exc

        if isinstance(content, list):
            content = "".join(p.get("text", "") for p in content if isinstance(p, dict))

        if not isinstance(content, str):
            raise DeepSeekAPIError("Response content was not a string.")

        return content.strip()
