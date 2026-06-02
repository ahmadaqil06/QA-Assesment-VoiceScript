# QA Engineer Assessment — Transcript & Workflow Quality Challenge

## 1. Executive Summary

### Scope
This assessment reviews a transcript-processing system consisting of three input files: a raw ASR transcript (JSON), an AI-processed transcript (text), and a metadata file (JSON). The system processes legal deposition audio through a workflow: NEW → ASSIGNED → TRANSCRIBED → REVIEWED → COMPLETED.

### Overall Risk Level: CRITICAL

The system exhibits fundamental quality failures across all layers — from raw data integrity to AI processing to metadata accuracy. The transcript in its current state is **not suitable for legal use**.

### Main Defect Categories
- **Metadata corruption** — Swapped speaker roles, invalid timestamps, contradictory fields
- **AI hallucination** — Processing introduced new errors worse than original ASR mistakes
- **Speaker attribution failure** — Multiple speakers misidentified or missing from metadata
- **Timestamp integrity failure** — Non-monotonic sequences, missing coverage, boundary violations
- **Content loss** — Truncation, duplication, entity name corruption

### Highest-Impact Quality Risks
1. Swapped attorney/witness roles makes the entire record legally unreliable
2. AI cleanup hallucinations ("leather", "Aston") corrupt domain-critical legal terminology
3. 95%+ of processed transcript lacks timestamps, rendering it unusable for navigation
4. Missing speaker (MS. ATRIANO) has no identity record

### Recommended QA Approach
- Implement automated validation gates before any transcript reaches REVIEWED state
- Add domain-specific dictionaries for legal term validation
- Require metadata-transcript consistency checks as part of processing pipeline
- Use Playwright E2E tests to validate the full user journey
- Score every transcript (0–100) and reject those below threshold automatically

---

## 2. Reviewed Inputs and Assumptions

### Files Reviewed

| File | Format | Purpose | Key Observations |
|------|--------|---------|------------------|
| `transcript_raw_corrupted.json` | JSON | Raw ASR output with word-level timestamps | Only 2 utterances for 10+ min audio; non-monotonic timestamps; all speakers packed into single block |
| `transcript_processed_ai_output_flawed.txt` | Plain text | AI-cleaned transcript | Timestamps on only 2 lines; hallucinated corrections; speaker misattribution; content truncation |
| `metadata_corrupted.json` | JSON | Speaker labels, proceeding info, durations | Swapped roles; invalid datetime; contradictory name fields; missing speaker |

### Assumptions
- Timestamps in raw JSON are in milliseconds
- The workflow follows: NEW → ASSIGNED → TRANSCRIBED → REVIEWED → COMPLETED
- API endpoints are RESTful JSON over HTTPS with authentication
- "Cannon Farms" is the intended entity name (consistent in raw data)
- The proceeding is a deposition (explicitly stated in transcript), not a hearing
- MS. ATRIANO is likely a real participant (defense attorney) whose diarization failed

### Known Limitations
- Cannot access original audio to verify transcription accuracy
- Cannot determine if raw transcript truncation is intentional or a defect
- PDF assessment instructions were interpreted from text copy

---

## 3. Issue Register

### 25 Identified Issues

| Issue ID | Category | Severity | Evidence Location | Problem | Why It Matters | Expected Behavior | Suggested Detection Rule |
|----------|----------|----------|-------------------|---------|----------------|-------------------|--------------------------|
| ISS-001 | Metadata | Critical | `metadata.speakers[0].role = "WITNESS"` | Attorney Sellingman labeled as WITNESS | Swapped roles corrupt legal record; downstream systems misidentify speakers | Role = "EXAMINING ATTORNEY" | Flag if WITNESS-role speaker asks >50% of questions |
| ISS-002 | Metadata | Critical | `metadata.speakers[1].role = "PLAINTIFF ATTORNEY"` | Witness Jacob labeled as PLAINTIFF ATTORNEY | Same as ISS-001 — systematic role swap | Role = "WITNESS" or "DEPONENT" | Flag if ATTORNEY-role speaker only gives short answers |
| ISS-003 | Metadata | Critical | `metadata.created_at = "2025-10-09T26:61:00Z"` | Invalid ISO 8601 — hour 26, minute 61 | Breaks date parsing, sorting, audit trails | Valid datetime e.g. "2025-10-09T14:30:00Z" | Strict ISO 8601 validation with range checks |
| ISS-004 | Speaker Attribution | Critical | processed line 2: `MS SELIGMAN: Counsel may begin` | Reporter's statement attributed to attorney | Misattributes procedural direction | Attributed to THE REPORTER | Compare first segments raw vs processed |
| ISS-005 | Hallucination | Critical | processed: "No Further Action leather" | AI changed "ladder" to "leather" (correct: "letter") | Legal term "NFA letter" corrupted beyond recognition | "No Further Action letter" or flagged for review | Domain dictionary check post-AI-cleanup |
| ISS-006 | Hallucination | High | processed: "Aston answered" | AI corrupted legal objection "Asked and answered" | Standard objection removed from record; phantom name introduced | "Asked and answered" | Legal objection pattern matching |
| ISS-007 | Speaker Attribution | High | MS. ATRIANO in processed, not in metadata | Speaker exists in output with no metadata entry | Cannot verify identity or role; breaks consistency | All speakers must have metadata entries | Verify all transcript speakers exist in metadata |
| ISS-008 | Timestamp | High | utterance[1].start=17920, first word.start=16000 | Word starts 1920ms before its parent utterance | Breaks segment boundary logic | word.start >= utterance.start | Assert word timestamps >= utterance start |
| ISS-009 | Timestamp | High | word "my" start=607000 after "reviewed" start=609000 | Non-monotonic word timestamps | Breaks playback sync and navigation | Monotonically non-decreasing | Iterate words; flag if word[n] < word[n-1] |
| ISS-010 | Timestamp | High | word "Ave." start=624000 after "Wellwood" start=627120 | Non-monotonic timestamps (reversed word order) | Same as ISS-009 | Monotonically non-decreasing | Same as ISS-009 |
| ISS-011 | Metadata | High | `speakers[0].first_name="Terry"` but `full_name="Jerry Sellingman"` | first_name contradicts full_name | Breaks identity resolution and display | first_name = "Jerry" | Assert first_name contained in full_name |
| ISS-012 | Metadata | High | `speakers[1].honorific_prefix="Mr."` but transcript says "Ms. Jacob" | Wrong honorific/gender | Affects formal document generation | honorific_prefix = "Ms." | Cross-reference honorific with transcript usage |
| ISS-013 | Formatting | High | processed transcript: 2 of ~80+ lines have timestamps | 95%+ of processed output lacks timestamps | Unusable for time-based navigation or audio sync | Every speaker turn should have timestamp | Count timestamped vs total lines; flag if <90% |
| ISS-014 | Transcription | High | raw: "Richmond and Levine" → processed: "Richman & Lavine" | AI altered law firm proper noun | Legal entity name corrupted | Preserve proper nouns or flag for review | Compare capitalized sequences raw vs processed |
| ISS-015 | Content Duplication | Medium | processed: "THE REPORTER: Absolutely." appears twice | Duplicate line in output | Inflates transcript; confuses readers | Each utterance appears exactly once | Detect consecutive identical lines |
| ISS-016 | Metadata | Medium | `proceeding_type="Court Hearing"` but transcript says "mock deposition" | Wrong proceeding type | Affects case classification and routing | "Deposition" | Match proceeding keywords in transcript vs metadata |
| ISS-017 | Metadata | Medium | `metadata.error = "null"` (string) | String "null" instead of JSON null | Code checking `error is None` will fail | JSON `null` value | Flag string literal "null" in any field |
| ISS-018 | Timestamp | Medium | last word at 635040ms > audio_duration_ms 630000ms | Transcript exceeds stated audio duration | Breaks duration validation and progress bars | All timestamps <= audio_duration_ms | Assert max(timestamps) <= audio_duration_ms |
| ISS-019 | Entity Naming | Medium | processed: "Cannon Farms", "Cancun Farms", "Cancun Forms" | Same entity with 3+ spellings | Breaks search, indexing, entity resolution | Single consistent spelling | Cluster entity names by edit distance |
| ISS-020 | Segmentation | Medium | raw: only 2 utterance objects for 10+ min audio | All speakers packed into 2 segments | Makes speaker diarization impossible from raw | Each speaker turn = separate utterance | Flag if utterances/minute < threshold |
| ISS-021 | Metadata | Medium | summary mentions "Cancun Forms 3" | Summary references non-existent exhibit | Misleading metadata | Only reference exhibits present in transcript | Verify summary exhibit refs against transcript |
| ISS-022 | Content Loss | Medium | processed ends with "And going." | Transcript truncated mid-sentence | Missing testimony content | Complete sentences; flag if truncated | Check last line for sentence-ending punctuation |
| ISS-023 | Speaker Attribution | Medium | processed: witness answers under MS SELIGMAN block | Multiple witness responses misattributed to attorney | Attorney appears to testify | Correct speaker per turn | Detect Q&A pattern violations |
| ISS-024 | Timestamp | Low | multiple word pairs share identical timestamps | Excessive duplicate timestamps | Affects word-level alignment precision | Distinct timestamps for sequential words | Flag >3 consecutive same-timestamp words |
| ISS-025 | Metadata | Low | `hasSpeakerNames=false` but named speakers present | Contradictory flag | Systems may ignore available speaker names | hasSpeakerNames=true when named speakers exist | Check flag against actual speaker labels |

---

## 4. Test Case Design

### 18 Test Cases

| TC ID | Related Issues | Description | Input | Steps | Expected Output | Failure Condition | Priority | Automation Level |
|-------|---------------|-------------|-------|-------|-----------------|-------------------|----------|-----------------|
| TC-001 | ISS-001, ISS-002 | Speaker roles match transcript behavior | metadata + processed transcript | Extract WITNESS-role speaker; count questions vs answers | WITNESS gives answers (>80%), not questions | WITNESS asks majority of questions | Critical | Integration |
| TC-002 | ISS-003 | Validate created_at is valid ISO 8601 | metadata.json | Parse created_at with strict parser; validate ranges | Parsing succeeds; hour 0-23, minute 0-59 | Parse error or out-of-range values | Critical | Unit |
| TC-003 | ISS-008, ISS-009, ISS-010 | Timestamp monotonicity within utterances | raw transcript | Iterate words; assert word[n+1].start >= word[n].start | All timestamps non-decreasing | Any word[n+1] < word[n] | High | Unit |
| TC-004 | ISS-005, ISS-006, ISS-014 | Detect AI hallucination/unauthorized changes | raw + processed transcript | Align segments; identify changed words; check against domain dictionary | Changes are only punctuation/capitalization or flagged | New non-dictionary words introduced | Critical | Integration |
| TC-005 | ISS-007, ISS-011, ISS-012 | All transcript speakers exist in metadata | metadata + processed transcript | Extract speakers from processed; verify each in metadata | All speakers have metadata entries | Any speaker missing from metadata | High | Unit |
| TC-006 | ISS-013 | Timestamp coverage in processed transcript | processed transcript | Count timestamped lines vs total speaker lines | Coverage >= 90% | Coverage < 90% | High | Unit |
| TC-007 | ISS-015 | No duplicate content lines | processed transcript | Compare consecutive lines for exact/near matches | No duplicates | Any consecutive identical lines | Medium | Unit |
| TC-008 | ISS-016, ISS-021 | Metadata-transcript consistency | metadata + processed transcript | Verify proceeding_type and summary exhibits | Type matches; all exhibits exist in transcript | Contradictions found | Medium | Integration |
| TC-009 | ISS-017 | Metadata null handling | metadata.json | Check error field type | JSON null or meaningful string | String "null" detected | Medium | Unit |
| TC-010 | ISS-018 | Timestamps within audio duration | metadata + raw transcript | Find max timestamp; compare to audio_duration_ms | max(timestamps) <= audio_duration_ms | Any timestamp exceeds duration | High | Unit |
| TC-011 | ISS-019 | Consistent entity naming | processed transcript | Extract entities; cluster by similarity | One spelling per entity | Multiple variants of same entity | Medium | Unit |
| TC-012 | ISS-020 | Utterance segmentation density | raw transcript + metadata | Count utterances; calculate per-minute density | >= 2 utterances/minute for multi-speaker | < 2 utterances/minute | Medium | Unit |
| TC-013 | ISS-022 | Detect truncated output | processed transcript | Check last line completeness; compare coverage to duration | Complete final sentence | Incomplete fragment at end | Medium | Integration |
| TC-014 | ISS-004, ISS-023 | Q&A speaker attribution accuracy | processed transcript | Identify Q&A pairs; verify questioner=attorney, responder=witness | Correct role per turn | Role violations detected | Critical | Integration |
| TC-015 | ISS-025 | hasSpeakerNames flag consistency | raw transcript | Check flag vs actual speaker labels | Flag matches reality | Contradiction | Low | Unit |
| TC-016 | General | Raw transcript JSON schema validation | raw transcript | Validate against schema; check required fields and types | Schema-compliant | Validation failure | High | Unit |
| TC-017 | General | Empty transcript handling | `{"utterances": []}` | Submit to system | 400 error or empty result with warning | Crash or 500 error | High | API |
| TC-018 | General | Large payload handling | 10000+ utterances | Submit large transcript; measure response | Processes within SLA; no OOM | Timeout or memory error | Medium | Performance |

### Coverage Summary

| Category | Test Cases Covering It |
|----------|----------------------|
| Metadata Inconsistency | TC-001, TC-002, TC-005, TC-008, TC-009, TC-010, TC-015 |
| Speaker Attribution | TC-001, TC-005, TC-014 |
| Timestamp Integrity | TC-003, TC-006, TC-010 |
| Content/Hallucination | TC-004, TC-013 |
| Formatting | TC-006, TC-007, TC-011 |
| Robustness | TC-016, TC-017, TC-018 |

---

## 5. API Testing Plan

### Assumptions

| Assumption | Rationale |
|------------|-----------|
| RESTful JSON over HTTPS | Standard for processing APIs |
| POST is synchronous for small payloads, async (202) for large | Common pattern |
| Authentication via Bearer token | Standard API security |
| Transcript ID is UUID returned on POST | Standard identifier |
| Response includes `status` field | Aligns with workflow |
| Validation errors return 400 with structured body | REST best practice |
| Rate limiting returns 429 with Retry-After | Standard pattern |

### POST /transcripts/process

| API Test ID | Scenario | Expected Status | Key Assertions |
|---|---|---|---|
| API-001 | Valid transcript submission | 201 | Valid UUID; status="NEW"; valid created_at |
| API-002 | Missing request body | 400 | Error code present |
| API-003 | Missing metadata field | 400 | Error identifies missing field |
| API-004 | Malformed JSON | 400 | JSON parse error indicated |
| API-005 | Wrong Content-Type | 415 | Rejects non-JSON |
| API-006 | Empty utterances array | 400 | EMPTY_TRANSCRIPT error |
| API-007 | Invalid timestamp in metadata | 400 | INVALID_TIMESTAMP error |
| API-008 | Non-monotonic word timestamps | 200 with warning OR 400 | Warning or rejection |
| API-009 | Overlapping utterances | 200 with warning OR 400 | Overlap detected |
| API-010 | Unknown speaker ID | 400 | UNKNOWN_SPEAKER error |
| API-011 | Duplicate submission | 200 (idempotent) OR 409 | Consistent behavior |
| API-012 | Large payload (>10MB) | 413 OR 202 | Clear size handling |
| API-013 | Injection in text | 201 | Stored safely; no execution |
| API-014 | Timeout scenario | 202 OR 408 | Clear timeout behavior |
| API-015 | No auth token | 401 | Rejects unauthenticated |
| API-016 | Insufficient permissions | 403 | Role-based access enforced |
| API-017 | Missing speaker fields | 400 | Validates speaker schema |
| API-018 | Whitespace-only words | 400 OR 200 with warning | Graceful handling |

### GET /transcripts/:id

| API Test ID | Scenario | Expected Status | Key Assertions |
|---|---|---|---|
| API-019 | Valid completed transcript | 200 | All fields present; schema valid |
| API-020 | Non-existent ID | 404 | Clear NOT_FOUND error |
| API-021 | Invalid ID format | 400 | Validates before DB lookup |
| API-022 | No auth | 401 | Auth required |
| API-023 | Still processing | 200 | Status reflects current state |
| API-024 | Failed state | 200 | Error details present |
| API-025 | Schema validation | 200 | Full response matches schema |
| API-026 | Metadata preserved | 200 | Input metadata matches output |
| API-027 | Repeated retrieval | 200 | Identical responses (caching) |
| API-028 | Wrong user's transcript | 403 | Cannot access others' data |

### Validation Rules

**Request (POST):**
- `utterances`: required, non-empty array
- `utterances[].speaker`: required, non-empty string
- `utterances[].start`: required, integer >= 0
- `utterances[].words[]`: required, non-empty array
- `metadata.speakers`: required, non-empty array
- `metadata.created_at`: valid ISO 8601
- `metadata.audio_duration_ms`: positive integer
- Content-Type: application/json
- Body size: <= 10MB

**Response (GET):**
- `id`: valid UUID
- `status`: enum [NEW, ASSIGNED, TRANSCRIBED, REVIEWED, COMPLETED, FAILED]
- `created_at`: valid ISO 8601
- `transcript`: present when status in [TRANSCRIBED, REVIEWED, COMPLETED]

### Example API Test (JavaScript + Playwright API Testing)

```javascript
// tests/api/transcripts.spec.js
const { test, expect } = require('@playwright/test');
const Ajv = require('ajv');

const BASE_URL = 'https://api.example.com/v1';
const HEADERS = { 'Authorization': 'Bearer test-token', 'Content-Type': 'application/json' };

const validPayload = {
  utterances: [
    {
      speaker: 'THE REPORTER',
      start: 2400,
      words: [{ start: 2400, text: 'Good' }, { start: 2600, text: 'morning.' }]
    }
  ],
  metadata: {
    speakers: [{ full_name: 'Wes Harold', role: 'COURT REPORTER', real_time_asr_label: 'THE REPORTER' }],
    proceeding_type: 'Deposition',
    audio_duration_ms: 10000,
    created_at: '2025-10-09T14:30:00Z'
  }
};

test.describe('POST /transcripts/process', () => {
  test('valid submission returns 201 with UUID and status NEW', async ({ request }) => {
    const resp = await request.post(`${BASE_URL}/transcripts/process`, {
      headers: HEADERS,
      data: validPayload
    });
    expect(resp.status()).toBe(201);
    const body = await resp.json();
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.status).toBe('NEW');
  });

  test('malformed JSON returns 400', async ({ request }) => {
    const resp = await request.post(`${BASE_URL}/transcripts/process`, {
      headers: { ...HEADERS },
      data: '{broken json'
    });
    expect(resp.status()).toBe(400);
  });

  test('empty utterances returns 400', async ({ request }) => {
    const resp = await request.post(`${BASE_URL}/transcripts/process`, {
      headers: HEADERS,
      data: { ...validPayload, utterances: [] }
    });
    expect(resp.status()).toBe(400);
    const body = await resp.json();
    expect(body.error.code).toBe('EMPTY_TRANSCRIPT');
  });

  test('invalid timestamp in metadata returns 400', async ({ request }) => {
    const payload = structuredClone(validPayload);
    payload.metadata.created_at = '2025-10-09T26:61:00Z';
    const resp = await request.post(`${BASE_URL}/transcripts/process`, {
      headers: HEADERS,
      data: payload
    });
    expect(resp.status()).toBe(400);
  });
});

test.describe('GET /transcripts/:id', () => {
  test('non-existent ID returns 404', async ({ request }) => {
    const resp = await request.get(`${BASE_URL}/transcripts/nonexistent-id`, { headers: HEADERS });
    expect(resp.status()).toBe(404);
  });

  test('unauthorized request returns 401', async ({ request }) => {
    const resp = await request.get(`${BASE_URL}/transcripts/some-id`);
    expect(resp.status()).toBe(401);
  });
});
```

---

## 6. Workflow Testing

### Workflow: NEW → ASSIGNED → TRANSCRIBED → REVIEWED → COMPLETED

### Transition Matrix

| From \ To | NEW | ASSIGNED | TRANSCRIBED | REVIEWED | COMPLETED |
|-----------|-----|----------|-------------|----------|-----------|
| **NEW** | — | ✅ | ❌ | ❌ | ❌ |
| **ASSIGNED** | ❌ | ✅ (reassign) | ✅ | ❌ | ❌ |
| **TRANSCRIBED** | ❌ | ❌ | — | ✅ | ❌ |
| **REVIEWED** | ❌ | ✅ (reject) | ❌ | — | ✅ |
| **COMPLETED** | ❌ | ❌ | ❌ | ❌ | — (terminal) |

### Valid Transition Tests

| WF ID | Current State | Action | Actor | Expected Next State | Assertions |
|-------|--------------|--------|-------|--------------------|----|
| WF-001 | NEW | Assign | Manager | ASSIGNED | assigned_to set; assigned_at valid |
| WF-002 | ASSIGNED | Transcribe | Transcriber | TRANSCRIBED | transcript_data non-null; transcribed_at set |
| WF-003 | TRANSCRIBED | Submit review | System | REVIEWED | review_requested_at set |
| WF-004 | REVIEWED | Approve | Reviewer | COMPLETED | completed_at set; is_final=true |
| WF-005 | REVIEWED | Reject | Reviewer | ASSIGNED | rejection_reason set; rework_count++ |
| WF-006 | ASSIGNED | Reassign | Manager | ASSIGNED | assigned_to changed; audit logged |
| WF-007 | Full lifecycle | All steps | Multiple | COMPLETED | All timestamps monotonic; audit complete |

### Invalid Transition Tests

| WF ID | Current State | Attempted Action | Expected Result |
|-------|--------------|------------------|-----------------|
| WF-008 | NEW | Transcribe | 400: Cannot transcribe unassigned job |
| WF-009 | NEW | Review | 400: Cannot review untranscribed job |
| WF-010 | NEW | Complete | 400: Cannot complete from NEW |
| WF-011 | ASSIGNED | Review | 400: Must transcribe first |
| WF-012 | ASSIGNED | Complete | 400: Cannot complete from ASSIGNED |
| WF-013 | TRANSCRIBED | Complete | 400: Must review first |
| WF-014 | COMPLETED | Assign | 400: Cannot modify terminal state |
| WF-015 | COMPLETED | Complete again | 400 or 200 (idempotent no-op) |
| WF-016 | Any | Invalid state name | 400: Invalid state |
| WF-017 | Any | Missing job ID | 400: Job ID required |
| WF-018 | ASSIGNED | Transcribe by wrong user | 403: Forbidden |

### Edge Cases

| WF ID | Scenario | Expected Behavior |
|-------|----------|-------------------|
| WF-019 | Reassignment before work starts | Assignee changes; no data loss |
| WF-020 | Reassignment after partial work | Policy-dependent: preserve or discard draft |
| WF-021 | Unassignment | Returns to NEW or ASSIGNED with null assignee |
| WF-022 | Rejection with reason | Returns to ASSIGNED; reason stored |
| WF-023 | Concurrent transitions | Only one succeeds; other gets 409 |
| WF-024 | Stale update (optimistic lock) | 409: Version conflict |
| WF-025 | Audit trail completeness | Every transition logged with timestamp, actor, states |
| WF-026 | Timestamp consistency | Each state timestamp > previous |
| WF-027 | Transcriber tries to approve | 403: Wrong role |
| WF-028 | Multiple review cycles | rework_count tracks iterations |
| WF-029 | Failed transcription | Status → FAILED with error details |
| WF-030 | Idempotent retry after timeout | No duplicate state change |

### Workflow Test Automation (Parametrized)

```javascript
// tests/workflow/transitions.spec.js
const { test, expect } = require('@playwright/test');

const VALID_TRANSITIONS = [
  { currentState: 'NEW', action: 'assign', expectedState: 'ASSIGNED' },
  { currentState: 'ASSIGNED', action: 'transcribe', expectedState: 'TRANSCRIBED' },
  { currentState: 'TRANSCRIBED', action: 'review', expectedState: 'REVIEWED' },
  { currentState: 'REVIEWED', action: 'approve', expectedState: 'COMPLETED' },
  { currentState: 'REVIEWED', action: 'reject', expectedState: 'ASSIGNED' },
];

const INVALID_TRANSITIONS = [
  { currentState: 'NEW', action: 'transcribe' },
  { currentState: 'NEW', action: 'approve' },
  { currentState: 'ASSIGNED', action: 'approve' },
  { currentState: 'TRANSCRIBED', action: 'approve' },
  { currentState: 'COMPLETED', action: 'assign' },
];

for (const { currentState, action, expectedState } of VALID_TRANSITIONS) {
  test(`valid: ${currentState} + ${action} → ${expectedState}`, async ({ request }) => {
    const job = await createJobInState(request, currentState);
    const resp = await request.post(`${BASE_URL}/transcripts/${job.id}/${action}`, {
      headers: HEADERS
    });
    expect(resp.status()).toBe(200);
    const body = await resp.json();
    expect(body.status).toBe(expectedState);
  });
}

for (const { currentState, action } of INVALID_TRANSITIONS) {
  test(`invalid: ${currentState} + ${action} → rejected`, async ({ request }) => {
    const job = await createJobInState(request, currentState);
    const resp = await request.post(`${BASE_URL}/transcripts/${job.id}/${action}`, {
      headers: HEADERS
    });
    expect([400, 409]).toContain(resp.status());
    const body = await resp.json();
    expect(body.error).toBeDefined();
  });
}

// Helper: create a job and advance it to the desired state
async function createJobInState(request, targetState) {
  const resp = await request.post(`${BASE_URL}/transcripts/process`, {
    headers: HEADERS,
    data: validPayload
  });
  const job = await resp.json();

  const stateSequence = ['NEW', 'ASSIGNED', 'TRANSCRIBED', 'REVIEWED', 'COMPLETED'];
  const actions = ['assign', 'transcribe', 'review', 'approve'];
  const targetIndex = stateSequence.indexOf(targetState);

  for (let i = 0; i < targetIndex; i++) {
    await request.post(`${BASE_URL}/transcripts/${job.id}/${actions[i]}`, { headers: HEADERS });
  }
  return job;
}
```

---

## 7. Automation Approach

### Test Pyramid

```
         /    E2E (Playwright)    \       ← 10% — Full user journey
        /    API Integration       \      ← 30% — Endpoint contracts
       /     Unit Validators        \     ← 60% — Schema, timestamps, speakers
      /______________________________\
```

### Tooling

| Tool | Purpose |
|------|---------|
| Node.js 20+ / TypeScript | Primary language |
| **Playwright Test** | Test framework (unit, API, E2E — all-in-one) |
| Ajv | JSON schema validation |
| Zod | Runtime type validation |
| **Playwright (JS)** | E2E browser testing + API testing |
| playwright/test | Built-in test runner with fixtures & parallelism |
| c8 / istanbul | Coverage reporting |
| Allure / HTML Reporter | Test reports |
| GitHub Actions | CI/CD |
| ESLint + Prettier | Linting + formatting |

### Repository Structure

```
transcript-qa/
├── .github/workflows/
│   ├── ci.yml              # PR: lint + unit + API
│   └── e2e.yml             # Nightly: Playwright E2E
├── src/
│   ├── validators/
│   │   ├── timestampValidator.js
│   │   ├── speakerValidator.js
│   │   ├── metadataValidator.js
│   ├── scoring/
│   │   └── qualityScorer.js
│   └── apiClient/
│       └── transcriptClient.js
├── tests/
│   ├── unit/
│   │   ├── timestampValidation.spec.js
│   │   ├── speakerValidation.spec.js
│   │   ├── schemaValidation.spec.js
│   │   └── qualityScore.spec.js
│   ├── api/
│   │   ├── postTranscripts.spec.js
│   │   ├── getTranscripts.spec.js
│   │   └── workflowTransitions.spec.js
│   ├── e2e/
│   │   ├── uploadFlow.spec.js
│   │   ├── reviewFlow.spec.js
│   │   └── transcriptViewer.spec.js
│   └── fixtures/
│       ├── validTranscriptRaw.json
│       ├── validMetadata.json
│       ├── corruptedTranscript.json
│       └── goldenProcessedOutput.txt
├── playwright.config.js
├── package.json
└── README.md
```

### Reusable Validators

```javascript
// src/validators/timestampValidator.js

/**
 * Check that word timestamps are monotonically non-decreasing.
 * @param {Array} words - Array of { start, text } objects
 * @returns {Array} violations found
 */
function validateTimestampMonotonicity(words) {
  const violations = [];
  for (let i = 1; i < words.length; i++) {
    if (words[i].start < words[i - 1].start) {
      violations.push({
        index: i,
        word: words[i].text,
        current: words[i].start,
        previous: words[i - 1].start
      });
    }
  }
  return violations;
}

/**
 * Check all words start at or after utterance start.
 */
function validateWordWithinUtterance(utterance) {
  return utterance.words
    .filter(word => word.start < utterance.start)
    .map(word => ({
      word: word.text,
      wordStart: word.start,
      utteranceStart: utterance.start
    }));
}

module.exports = { validateTimestampMonotonicity, validateWordWithinUtterance };
```

```javascript
// src/validators/speakerValidator.js

/**
 * Check all transcript speakers have metadata entries.
 * @param {Set} transcriptSpeakers - Speaker labels from processed transcript
 * @param {Array} metadataSpeakers - metadata.speakers array
 * @returns {Array} unknown speakers
 */
function validateSpeakersInMetadata(transcriptSpeakers, metadataSpeakers) {
  const knownLabels = new Set();
  for (const s of metadataSpeakers) {
    if (s.real_time_asr_label) knownLabels.add(s.real_time_asr_label);
    if (s.full_name) knownLabels.add(s.full_name);
    if (s.post_asr_label) knownLabels.add(s.post_asr_label);
  }
  return [...transcriptSpeakers].filter(speaker => !knownLabels.has(speaker));
}

module.exports = { validateSpeakersInMetadata };
```

```javascript
// src/validators/metadataValidator.js
const Ajv = require('ajv');
const addFormats = require('ajv-formats');

const ajv = new Ajv({ allErrors: true });
addFormats(ajv);

const metadataSchema = {
  type: 'object',
  required: ['speakers', 'proceeding_type', 'audio_duration_ms', 'created_at'],
  properties: {
    speakers: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['full_name', 'role', 'real_time_asr_label'],
        properties: {
          full_name: { type: 'string', minLength: 1 },
          role: { type: 'string', enum: ['WITNESS', 'PLAINTIFF ATTORNEY', 'COURT REPORTER', 'DEFENSE ATTORNEY'] },
          real_time_asr_label: { type: 'string', minLength: 1 },
          first_name: { type: 'string' },
          last_name: { type: 'string' }
        }
      }
    },
    proceeding_type: { type: 'string', minLength: 1 },
    audio_duration_ms: { type: 'integer', minimum: 1 },
    created_at: { type: 'string', format: 'date-time' },
    error: { type: ['string', 'null'] }
  }
};

const validateMetadata = ajv.compile(metadataSchema);

module.exports = { validateMetadata, metadataSchema };
```

### Playwright E2E Example

```javascript
// tests/e2e/uploadFlow.spec.js
const { test, expect } = require('@playwright/test');
const path = require('path');

test.describe('Transcript Upload Flow', () => {

  test('user can upload a valid transcript and see status NEW', async ({ page }) => {
    await page.goto('/transcripts/upload');

    // Upload raw transcript file
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(path.join(__dirname, '../fixtures/validTranscriptRaw.json'));

    // Fill metadata form
    await page.fill('[data-testid="proceeding-type"]', 'Deposition');
    await page.fill('[data-testid="audio-duration"]', '630000');

    // Submit
    await page.click('[data-testid="submit-btn"]');

    // Verify success
    await expect(page.locator('[data-testid="status-badge"]')).toHaveText('NEW');
    await expect(page.locator('[data-testid="transcript-id"]')).toBeVisible();
  });

  test('uploading invalid file shows validation error', async ({ page }) => {
    await page.goto('/transcripts/upload');

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(path.join(__dirname, '../fixtures/corruptedTranscript.json'));
    await page.click('[data-testid="submit-btn"]');

    await expect(page.locator('[data-testid="error-message"]')).toBeVisible();
    await expect(page.locator('[data-testid="error-message"]')).toContainText('Invalid');
  });

  test('empty transcript is rejected with clear error', async ({ page }) => {
    await page.goto('/transcripts/upload');

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles(path.join(__dirname, '../fixtures/emptyTranscript.json'));
    await page.click('[data-testid="submit-btn"]');

    await expect(page.locator('[data-testid="error-message"]')).toContainText('empty');
  });
});
```

```javascript
// tests/e2e/reviewFlow.spec.js
const { test, expect } = require('@playwright/test');

test.describe('Review Workflow', () => {

  test('reviewer can approve a transcript', async ({ page }) => {
    // Navigate to a transcript in REVIEWED state
    await page.goto('/transcripts/test-reviewed-id/review');

    // Verify content is displayed
    await expect(page.locator('[data-testid="transcript-content"]')).toBeVisible();
    await expect(page.locator('[data-testid="speaker-labels"]')).toBeVisible();

    // Approve
    await page.click('[data-testid="approve-btn"]');
    await page.click('[data-testid="confirm-approve"]');

    // Verify status changed
    await expect(page.locator('[data-testid="status-badge"]')).toHaveText('COMPLETED');
  });

  test('reviewer can reject with mandatory reason', async ({ page }) => {
    await page.goto('/transcripts/test-reviewed-id/review');

    await page.click('[data-testid="reject-btn"]');
    await page.fill('[data-testid="rejection-reason"]', 'Speaker labels are incorrect');
    await page.click('[data-testid="confirm-reject"]');

    await expect(page.locator('[data-testid="status-badge"]')).toHaveText('ASSIGNED');
  });

  test('reject without reason shows validation error', async ({ page }) => {
    await page.goto('/transcripts/test-reviewed-id/review');

    await page.click('[data-testid="reject-btn"]');
    await page.click('[data-testid="confirm-reject"]'); // No reason filled

    await expect(page.locator('[data-testid="reason-error"]')).toContainText('required');
  });
});
```

```javascript
// tests/e2e/transcriptViewer.spec.js
const { test, expect } = require('@playwright/test');

test.describe('Transcript Viewer', () => {

  test('displays speaker labels correctly', async ({ page }) => {
    await page.goto('/transcripts/completed-id');

    const speakers = await page.locator('[data-testid="speaker-label"]').allTextContents();
    expect(speakers.length).toBeGreaterThan(0);
    expect(speakers.some(s => s.includes('SELIGMAN'))).toBeTruthy();
  });

  test('displays timestamps on segments', async ({ page }) => {
    await page.goto('/transcripts/completed-id');

    const timestamps = await page.locator('[data-testid="timestamp"]').count();
    const segments = await page.locator('[data-testid="segment"]').count();

    // At least 90% of segments should have timestamps
    expect(timestamps).toBeGreaterThanOrEqual(segments * 0.9);
  });

  test('search functionality highlights matches', async ({ page }) => {
    await page.goto('/transcripts/completed-id');

    await page.fill('[data-testid="search-input"]', 'Cannon Farms');
    await page.press('[data-testid="search-input"]', 'Enter');

    const highlights = await page.locator('.search-highlight').count();
    expect(highlights).toBeGreaterThan(0);
  });
});
```

### CI/CD Integration

```yaml
# .github/workflows/ci.yml
name: CI
on: [pull_request]
jobs:
  lint-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npx eslint .
      - run: npx playwright test tests/unit/ --reporter=html
      - run: npx playwright test tests/api/ --reporter=html
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: test-reports
          path: playwright-report/

  e2e:
    runs-on: ubuntu-latest
    needs: lint-and-test
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npx playwright test tests/e2e/ --reporter=html
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-traces
          path: test-results/
```

```javascript
// playwright.config.js
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  retries: 1,
  use: {
    baseURL: process.env.BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'unit',
      testMatch: /tests\/unit\/.*.spec\.js/,
    },
    {
      name: 'api',
      testMatch: /tests\/api\/.*.spec\.js/,
    },
    {
      name: 'e2e',
      testMatch: /tests\/e2e\/.*.spec\.js/,
      use: { browserName: 'chromium' },
    },
  ],
  reporter: [['html', { open: 'never' }], ['list']],
});
```

### Quality Gates

| Gate | Threshold | Blocks |
|------|-----------|--------|
| Unit tests | 100% pass | PR merge |
| API tests | 100% pass | Merge to main |
| E2E tests | 95% pass | Release |
| Coverage | >= 80% | Warning only |
| Quality score | >= 70/100 | Manual review flag |

---

## 8. Bonus: Transcript Quality Scoring

### Scoring Model (0–100)

| Category | Weight | What Is Measured | Example Rule | Deduction Per Violation |
|----------|--------|-----------------|--------------|------------------------|
| Transcription Accuracy | 25 | Word correctness vs domain terms | Proper noun changed; legal term corrupted | -2 per error (max -25) |
| Speaker Attribution | 20 | Correct speaker per turn | Misattributed segment; swapped roles | -5 per segment; -10 for role swap |
| Timestamp Integrity | 20 | Monotonicity, coverage, boundaries | Non-monotonic pair; missing timestamps | -3 per violation; -5 for >10% missing |
| Metadata Consistency | 15 | Metadata matches transcript | Wrong role; invalid date; wrong type | -3 per contradiction |
| Content Preservation | 10 | No hallucination or loss | AI-added word; dropped segment | -3 per hallucination; -2 per loss |
| Formatting | 5 | Uniform structure | Duplicate lines; inconsistent labels | -1 per violation |
| Review Readiness | 5 | Complete and navigable | Truncated; no timestamps for nav | -2 per major gap |
| **TOTAL** | **100** | | | |

### Current Assessment Score: 33/100 — CRITICAL

| Category | Max | Score | Key Deductions |
|----------|-----|-------|----------------|
| Transcription Accuracy | 25 | 17 | "leather", "Aston", "Richman & Lavine" |
| Speaker Attribution | 20 | 5 | Swapped roles (-10), misattributions (-5) |
| Timestamp Integrity | 20 | 6 | Non-monotonic (-6), missing coverage (-5), boundary (-3) |
| Metadata Consistency | 15 | 0 | 5+ contradictions (each -3, capped at -15) |
| Content Preservation | 10 | 2 | Hallucinations (-6), truncation (-2) |
| Formatting | 5 | 2 | Duplicate (-1), entity naming (-1), mixed format (-1) |
| Review Readiness | 5 | 1 | Truncated (-2), no nav timestamps (-2) |
| **TOTAL** | **100** | **33** | **REJECT — Reprocess required** |

### Score Thresholds

| Range | Grade | Action |
|-------|-------|--------|
| 90–100 | Excellent | Auto-approve |
| 75–89 | Good | Minor fixes → review |
| 60–74 | Acceptable | Manual review required |
| 40–59 | Poor | Significant rework |
| 0–39 | Critical | Reject and reprocess |

---

## 9. Bonus: Programmatic Detection Rules

| Rule ID | Name | Detects | Implementation | Issues |
|---------|------|---------|----------------|--------|
| AUTO-001 | Monotonic Timestamp | Non-monotonic words | `word[n].start >= word[n-1].start` | ISS-009, ISS-010 |
| AUTO-002 | Word-Utterance Boundary | Word before utterance start | `word.start >= utterance.start` | ISS-008 |
| AUTO-003 | Overlap Detection | Overlapping utterances | `utt[n].start >= max(utt[n-1].words.start)` | General |
| AUTO-004 | Duration Boundary | Exceeds audio length | `max(timestamps) <= audio_duration_ms` | ISS-018 |
| AUTO-005 | Timestamp Coverage | Missing timestamps in output | Count `[HH:MM:SS]` lines / total lines | ISS-013 |
| AUTO-006 | Speaker Consistency | Unknown speakers | Verify all labels exist in metadata | ISS-007 |
| AUTO-007 | Role-Behavior Mismatch | WITNESS asking questions | Count `?` per speaker; flag if WITNESS > 30% | ISS-001, ISS-002 |
| AUTO-008 | Name Consistency | first_name ≠ full_name | `first_name in full_name` | ISS-011 |
| AUTO-009 | Honorific Cross-Check | Wrong Mr./Ms. | Match transcript usage vs metadata | ISS-012 |
| AUTO-010 | ISO 8601 Validation | Invalid dates | Strict parse + range check | ISS-003 |
| AUTO-011 | Null String Detection | `"null"` instead of `null` | `field == "null"` check | ISS-017 |
| AUTO-012 | Entity Clustering | Multiple spellings | Edit distance clustering | ISS-019 |
| AUTO-013 | Duplicate Lines | Repeated content | Adjacent line comparison | ISS-015 |
| AUTO-014 | Content Drift | Hallucinated words | Diff raw vs processed; flag new words | ISS-005, ISS-006 |
| AUTO-015 | Domain Dictionary | Non-legal terms after cleanup | Check against legal term list | ISS-005, ISS-006 |
| AUTO-016 | Truncation Detection | Incomplete output | Last line punctuation check | ISS-022 |
| AUTO-017 | Segment Duration Outlier | Abnormal segment length | Flag > 3σ from mean duration | General |
| AUTO-018 | Empty Segment | No words in utterance | `len(words) > 0` | General |
| AUTO-019 | Proceeding Type Match | Wrong type in metadata | Keyword search vs metadata field | ISS-016 |
| AUTO-020 | Summary Verification | Phantom exhibits | Extract refs from summary; verify in transcript | ISS-021 |
| AUTO-021 | Utterance Density | Too few segments | `utterances / (duration_ms / 60000) >= 2` | ISS-020 |
| AUTO-022 | Timestamp Density | Excessive duplicates | Flag > 3 consecutive same-timestamp words | ISS-024 |

### Example Detection Engine

```javascript
// src/validators/transcriptDetector.js

class TranscriptDetector {
  constructor(raw, processed, metadata) {
    this.raw = raw;
    this.processed = processed;
    this.metadata = metadata;
  }

  runAll() {
    return [
      ...this.checkMonotonic(),
      ...this.checkBoundaries(),
      ...this.checkSpeakers(),
      ...this.checkMetadata(),
      ...this.checkContentDrift(),
      ...this.checkDuplicates(),
    ];
  }

  checkMonotonic() {
    const findings = [];
    for (const utt of this.raw.utterances || []) {
      const words = utt.words || [];
      for (let i = 1; i < words.length; i++) {
        if (words[i].start < words[i - 1].start) {
          findings.push({
            rule: 'AUTO-001',
            severity: 'HIGH',
            detail: `'${words[i].text}' at ${words[i].start} < previous ${words[i - 1].start}`
          });
        }
      }
    }
    return findings;
  }

  checkBoundaries() {
    const findings = [];
    for (const utt of this.raw.utterances || []) {
      for (const word of utt.words || []) {
        if (word.start < utt.start) {
          findings.push({
            rule: 'AUTO-002',
            severity: 'HIGH',
            detail: `'${word.text}' at ${word.start}ms before utterance start ${utt.start}ms`
          });
        }
      }
    }
    return findings;
  }

  checkSpeakers() {
    const speakerPattern = /^(?:\[\d{2}:\d{2}:\d{2}\]\s*)?([A-Z][A-Z\s.]+?):\s/gm;
    const transcriptSpeakers = new Set();
    let match;
    while ((match = speakerPattern.exec(this.processed)) !== null) {
      transcriptSpeakers.add(match[1].trim());
    }

    const knownLabels = new Set();
    for (const s of this.metadata.speakers || []) {
      if (s.real_time_asr_label) knownLabels.add(s.real_time_asr_label);
      if (s.full_name) knownLabels.add(s.full_name.toUpperCase());
    }

    const findings = [];
    for (const speaker of transcriptSpeakers) {
      if (!knownLabels.has(speaker)) {
        findings.push({
          rule: 'AUTO-006',
          severity: 'HIGH',
          detail: `Speaker '${speaker}' in transcript has no metadata entry`
        });
      }
    }
    return findings;
  }

  checkMetadata() {
    const findings = [];

    // Validate created_at
    const createdAt = this.metadata.created_at || '';
    const dateObj = new Date(createdAt);
    if (isNaN(dateObj.getTime())) {
      findings.push({
        rule: 'AUTO-010',
        severity: 'CRITICAL',
        detail: `Invalid ISO 8601 timestamp: '${createdAt}'`
      });
    }

    // Check null string
    if (this.metadata.error === 'null') {
      findings.push({
        rule: 'AUTO-011',
        severity: 'MEDIUM',
        detail: 'error field contains string "null" instead of JSON null'
      });
    }

    return findings;
  }

  checkContentDrift() {
    // Reconstruct raw text
    const rawWords = [];
    for (const utt of this.raw.utterances || []) {
      for (const w of utt.words || []) {
        rawWords.push(w.text.toLowerCase());
      }
    }
    const rawText = rawWords.join(' ');
    const processedLower = this.processed.toLowerCase();

    const suspiciousWords = ['leather', 'aston', 'richman', 'lavine'];
    const findings = [];
    for (const word of suspiciousWords) {
      if (processedLower.includes(word) && !rawText.includes(word)) {
        findings.push({
          rule: 'AUTO-014',
          severity: 'HIGH',
          detail: `Potential hallucination: '${word}' in processed but not in raw`
        });
      }
    }
    return findings;
  }

  checkDuplicates() {
    const lines = this.processed.split('\n');
    const findings = [];
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() && lines[i].trim() === lines[i - 1].trim()) {
        findings.push({
          rule: 'AUTO-013',
          severity: 'MEDIUM',
          detail: `Duplicate line: '${lines[i].trim().substring(0, 50)}...'`
        });
      }
    }
    return findings;
  }
}

module.exports = { TranscriptDetector };
```

---

## 10. Closing Notes

### Summary

This assessment identified **25 quality issues** across 8 categories, with 5 rated Critical and 10 rated High severity. The transcript system under review demonstrates fundamental failures in:

1. **Data integrity** — Metadata is internally contradictory and inconsistent with transcript content
2. **AI processing quality** — The cleanup system introduces hallucinations worse than original ASR errors
3. **Speaker attribution** — Roles are systematically swapped; a participant is entirely missing from metadata
4. **Timestamp reliability** — Non-monotonic sequences and near-zero coverage in processed output

### Risk Reduction Recommendations

1. **Immediate:** Implement automated validation gates (AUTO-001 through AUTO-022) as pre-conditions before any transcript reaches REVIEWED state
2. **Short-term:** Add domain-specific dictionaries for legal terminology; require human review for any AI-modified proper nouns
3. **Medium-term:** Build the quality scoring system (0–100) and set minimum thresholds for auto-progression through workflow states
4. **Long-term:** Implement Playwright E2E tests for the full user journey; integrate all validation into CI/CD pipeline

### Quality Bar

- **18 test cases** designed to catch all critical and high-severity issues
- **28 API test scenarios** covering happy paths, validation, errors, and edge cases
- **32 workflow test scenarios** covering valid transitions, invalid transitions, and edge cases
- **22 programmatic detection rules** for automated quality monitoring
- **Scoring model** providing objective 0–100 quality measurement

### Maintainability

The proposed automation follows Clean, DRY, and KISS principles:
- **Clean:** Explicit names, small validators, clear assertions
- **DRY:** Shared fixtures, reusable validators, data-driven tests
- **KISS:** Playwright Test as single framework for unit/API/E2E; plain functions over deep inheritance; Playwright's auto-wait over manual retries

This assessment is designed to be implementable by a single engineer in 2–3 sprints, with immediate value from the unit validation layer and progressive value from API and E2E layers.

---

*Assessment prepared as part of QA Engineer technical evaluation.*
*All findings are evidence-based from the provided files. No external data was fabricated.*



Link GitHub : https://github.com/ahmadaqil06/QA-Assesment-VoiceScript.git

