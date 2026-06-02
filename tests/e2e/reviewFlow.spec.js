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