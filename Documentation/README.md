# QA Engineer Assessment Files — Moonlight Plaza

You are given three files:

1. `transcript_raw_corrupted.json` — raw ASR-style transcript output with word timestamps.
2. `transcript_processed_ai_output_flawed.txt` — a processed transcript produced by a hypothetical AI cleanup system.
3. `metadata_corrupted.json` — metadata extracted from the proceeding.

Use these files to complete the QA Engineer Assessment.

## Your tasks

Review the transcript and metadata and produce:

1. At least 10 issues, including transcription errors, formatting problems, speaker attribution issues, and timestamp inconsistencies.
2. At least 8 test cases that would catch these issues.
3. A testing plan for:
   - `POST /transcripts/process`
   - `GET /transcripts/:id`
4. Workflow tests for:
   - `NEW → ASSIGNED → TRANSCRIBED → REVIEWED → COMPLETED`
5. A proposed automation approach.

## Notes

Some issues are obvious and some are subtle. We are interested in your ability to reason about transcript quality, metadata consistency, speaker attribution, timestamps, API behavior, and workflow state transitions.
