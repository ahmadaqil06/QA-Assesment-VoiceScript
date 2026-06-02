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