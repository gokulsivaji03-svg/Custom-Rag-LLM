from __future__ import annotations

import json
import re
from datetime import datetime
from pathlib import Path

from schemas import (
    EntrySummary,
    SavedEntry,
    model_dump_json_compat,
)


class EntryNotFoundError(FileNotFoundError):
    pass


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", value.lower()).strip("-")
    return slug or "entry"


class EntryStorage:
    def __init__(self, data_dir: str | Path) -> None:
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)

    def _file_path(self, entry_id: str) -> Path:
        return self.data_dir / f"{entry_id}.json"

    def save_entry(self, saved: SavedEntry) -> SavedEntry:
        path = self._file_path(saved.id)
        path.write_text(model_dump_json_compat(saved, indent=2), encoding="utf-8")
        return saved

    def create_saved_entry(self, message: str, response) -> SavedEntry:
        now = datetime.utcnow()
        preview = message[:60].strip()
        slug = slugify(preview)
        entry_id = f"{now.strftime('%Y-%m-%d')}-{slug}-{now.strftime('%H%M%S')}"
        saved = SavedEntry(
            id=entry_id,
            saved_at=now,
            message=message,
            response=response,
        )
        return self.save_entry(saved)

    def list_entries(self) -> list[EntrySummary]:
        summaries: list[EntrySummary] = []
        for path in sorted(self.data_dir.glob("*.json"), reverse=True):
            saved = self._read_path(path)
            summaries.append(
                EntrySummary(
                    id=saved.id,
                    saved_at=saved.saved_at,
                    title=saved.response.title,
                    summary=saved.response.summary,
                    preview=saved.message[:120],
                )
            )
        return sorted(summaries, key=lambda item: item.saved_at, reverse=True)

    def get_entry(self, entry_id: str) -> SavedEntry:
        path = self._file_path(entry_id)
        if not path.exists():
            raise EntryNotFoundError(entry_id)
        return self._read_path(path)

    def delete_entry(self, entry_id: str) -> None:
        path = self._file_path(entry_id)
        if not path.exists():
            raise EntryNotFoundError(entry_id)
        path.unlink()

    def export_markdown(self, saved: SavedEntry) -> str:
        def bulletify(values: list[str]) -> str:
            if not values:
                return "- None"
            return "\n".join(f"- {item}" for item in values)

        diagnosis_lines = ""
        for d in saved.response.idea_diagnosis:
            diagnosis_lines += f"""### {d.user_idea}
- Classification: {d.classification}
- What was good: {d.what_was_good}
- Why it fell short: {d.why_it_fell_short}
- Better next step: {d.better_next_step}

"""

        hint_lines = "\n".join(f"{h.level}. {h.hint}" for h in saved.response.hints)

        return f"""# {saved.response.title or "Reflection"}

Saved at: {saved.saved_at.isoformat()}Z

## My Reflection
{saved.message}

## Summary
{saved.response.summary}

## Constraints Analysis
Important constraints:
{bulletify(saved.response.constraints_analysis.important_constraints)}

What they imply:
{bulletify(saved.response.constraints_analysis.what_they_imply)}

Can brute force pass: {saved.response.constraints_analysis.can_brute_force_pass}

## Brute Force Analysis
Approach: {saved.response.brute_force_analysis.approach}
Time complexity: {saved.response.brute_force_analysis.time_complexity}
{saved.response.brute_force_analysis.why_it_passes_or_fails}

## Idea Diagnosis
{diagnosis_lines}
## Metacognition
- Missed checkpoint: {saved.response.metacognition.missed_checkpoint}
- Better question: {saved.response.metacognition.better_question}
- Key observation: {saved.response.metacognition.key_observation}
- Why first instinct: {saved.response.metacognition.why_first_instinct}
- Thinking correction: {saved.response.metacognition.thinking_correction}

## Hints
{hint_lines}

## What to Improve
{bulletify(saved.response.what_to_improve)}
"""

    def _read_path(self, path: Path) -> SavedEntry:
        raw = path.read_text(encoding="utf-8")
        data = json.loads(raw)
        if hasattr(SavedEntry, "model_validate"):
            return SavedEntry.model_validate(data)
        return SavedEntry.parse_obj(data)
