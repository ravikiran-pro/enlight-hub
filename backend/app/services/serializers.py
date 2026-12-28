from typing import Any

from app.db.models import (
    CueEventRow,
    DayCheckRow,
    DecisionRow,
    EntryRow,
    ExperimentRow,
    LessonRow,
    MemoryFactRow,
    MessageRow,
    ReviewViewRow,
    RevisitRow,
    RoutineRow,
    SessionRow,
    UsageRow,
    VoiceNoteRow,
)

DEFAULT_PROFILE: dict[str, Any] = {
    "onboardedAt": None,
    "answers": {},
    "discovery": "wide",
    "introPath": "full",
    "moment": {"kind": None, "what": "", "within": "", "when": None, "whenText": "", "wonder": ""},
    "openQuestion": "",
    "planRemoved": [],
    "planAdded": [],
    "sitOn": True,
    "upgraded": True,
    "laterAt": None,
    "reason": None,
    "reasonOwnText": "",
    "detail": None,
    "scrollStart": None,
    "lastTimeBefore": "",
    "lastTimeDid": "",
    "lastTimeNoticed": "",
    "keepLastTime": True,
    "feelings": [],
    "triedBefore": [],
    "madeHarder": [],
    "helpStyle": "quiet",
    "language": None,
    "focusText": "",
    "preferredPracticeIds": [],
    "sitPracticeId": "silent-sitting",
    "sitDurationSec": 300,
    "includeSitsInMap": True,
    "guideLength": "medium",
    "onboardingAt": "journey",
    "themeMode": "system",
    "hapticsOn": True,
    "sound": {"startBell": True, "endBell": True, "interval": 0, "rain": False},
    "showDrafts": False,
}

DEFAULT_REMINDERS: dict[str, Any] = {
    "window": {"startMinute": 480, "lengthMinute": 840},
    "quiet": {"startMinute": 1320, "endMinute": 420},
    "frequency": "normal",
    "perDay": 4,
    "kinds": [],
    "adapt": False,
    "enabled": True,
    "discreetPreviews": True,
    "vibrate": True,
    "chime": True,
    "pauseAll": False,
    "weekdays": [0, 1, 2, 3, 4, 5, 6],
    "timing": "varied",
    "fixedTimes": [600, 900, 1140],
    "evening": True,
}

DEFAULT_JOURNAL_REMINDERS: dict[str, Any] = {
    "enabled": False,
    "times": [540, 1260],
}

DEFAULT_MEDITATION_REMINDERS: dict[str, Any] = {
    "enabled": False,
    "times": [420],
}


def entry_to_dict(r: EntryRow) -> dict[str, Any]:
    return {
        "id": r.id,
        "kind": r.kind,
        "createdAt": r.created_at,
        "dayKey": r.day_key,
        "situation": r.situation,
        "feeling": r.feeling,
        "thought": r.thought,
        "action": r.action,
        "consequence": r.consequence,
        "intention": r.intention,
        "tags": r.tags or [],
        "source": r.source,
        "practiceId": r.practice_id,
        "usefulness": r.usefulness,
        "difficulty": r.difficulty,
        "deleted": r.deleted,
        "sample": r.sample,
        "planned": r.planned,
        "nextStep": r.next_step,
        "nextPlace": r.next_place,
        "noticedWhen": r.noticed_when,
        "prompted": r.prompted,
        "mutedTags": r.muted_tags or [],
        "bodyMarks": r.body_marks or {},
        "partOrder": r.part_order or [],
        "editedAt": r.edited_at,
    }


def session_to_dict(r: SessionRow) -> dict[str, Any]:
    return {
        "id": r.id,
        "practiceId": r.practice_id,
        "startedAt": r.started_at,
        "endedAt": r.ended_at,
        "plannedSec": r.planned_sec,
        "actualSec": r.actual_sec,
        "status": r.status,
        "note": r.note,
        "star": r.star,
        "urgeBefore": r.urge_before,
        "urgeAfter": r.urge_after,
        "stopReason": r.stop_reason,
        "taps": r.taps,
        "labels": r.labels or [],
        "carried": r.carried,
        "approach": r.approach,
        "strain": r.strain,
        "feelingBefore": r.feeling_before,
        "feelingAfter": r.feeling_after,
        "technique": r.technique,
        "inMap": r.in_map,
    }


def cue_to_dict(r: CueEventRow) -> dict[str, Any]:
    return {
        "id": r.id,
        "plannedAt": r.planned_at,
        "dayKey": r.day_key,
        "kind": r.kind,
        "practiceId": r.practice_id,
        "answer": r.answer,
        "answeredAt": r.answered_at,
    }


def decision_to_dict(r: DecisionRow) -> dict[str, Any]:
    return {
        "key": r.key,
        "status": r.status,
        "updatedAt": r.updated_at,
        "wording": r.wording,
        "exceptionIds": r.exception_ids or [],
        "firstMoment": r.first_moment,
    }


def message_to_dict(r: MessageRow) -> dict[str, Any]:
    return {
        "id": r.id,
        "role": r.role,
        "content": r.content,
        "createdAt": r.created_at,
        "sourceIds": r.source_ids or [],
        "entryIds": r.entry_ids or [],
        "suggestedAction": r.suggested_action,
    }


def fact_to_dict(r: MemoryFactRow) -> dict[str, Any]:
    return {
        "id": r.id,
        "text": r.text,
        "source": r.source,
        "createdAt": r.created_at,
    }


def voice_to_dict(r: VoiceNoteRow) -> dict[str, Any]:
    return {
        "id": r.id,
        "entryId": r.entry_id,
        "file": r.file,
        "seconds": r.seconds,
        "transcript": r.transcript,
        "createdAt": r.created_at,
    }


def routine_to_dict(r: RoutineRow) -> dict[str, Any]:
    return {"id": r.id, "name": r.name, "steps": r.steps or [], "createdAt": r.created_at}


def usage_to_dict(r: UsageRow) -> dict[str, Any]:
    return {"dayKey": r.day_key, "app": r.app, "label": r.label, "minutes": r.minutes, "opens": r.opens}


def lesson_to_dict(r: LessonRow) -> dict[str, Any]:
    return {
        "id": r.id,
        "title": r.title,
        "body": r.body,
        "attribution": r.attribution,
        "sourceUrl": r.source_url,
        "sourceNote": r.source_note,
        "rights": r.rights,
        "contraryView": r.contrary_view,
        "limits": r.limits,
        "topics": r.topics or [],
        "practiceIds": r.practice_ids or [],
        "review": {"comparedOn": r.compared_on, "approvedBy": r.approved_by} if r.compared_on else None,
    }


def day_check_to_dict(r: DayCheckRow) -> dict[str, Any]:
    return {**r.data, "dayKey": r.day_key, "createdAt": r.created_at}


def experiment_to_dict(r: ExperimentRow) -> dict[str, Any]:
    return {**r.data, "id": r.id, "createdAt": r.created_at}


def review_to_dict(r: ReviewViewRow) -> dict[str, Any]:
    return {**r.data, "weekKey": r.week_key, "createdAt": r.created_at}


def revisit_to_dict(r: RevisitRow) -> dict[str, Any]:
    return {**r.data, "targetId": r.target_id, "createdAt": r.created_at}
