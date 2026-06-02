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