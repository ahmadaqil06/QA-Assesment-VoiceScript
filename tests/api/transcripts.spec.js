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
  test('Valid submission returns 201 with UUID and status NEW', async ({ request }) => {
    const resp = await request.post(`${BASE_URL}/transcripts/process`, {
      headers: HEADERS,
      data: validPayload
    });
    expect(resp.status()).toBe(201);
    const body = await resp.json();
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.status).toBe('NEW');
  });

  test('Malformed JSON returns 400', async ({ request }) => {
    const resp = await request.post(`${BASE_URL}/transcripts/process`, {
      headers: { ...HEADERS },
      data: '{broken json'
    });
    expect(resp.status()).toBe(400);
  });

  test('Empty utterances returns 400', async ({ request }) => {
    const resp = await request.post(`${BASE_URL}/transcripts/process`, {
      headers: HEADERS,
      data: { ...validPayload, utterances: [] }
    });
    expect(resp.status()).toBe(400);
    const body = await resp.json();
    expect(body.error.code).toBe('EMPTY_TRANSCRIPT');
  });

  test('Invalid timestamp in metadata returns 400', async ({ request }) => {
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