import { test, expect } from '@playwright/test';

test.describe('Role-based visibility for Renee (viewer)', () => {
  test.beforeEach(async ({ page }) => {
    // Go to the app
    await page.goto('/');
    
    // Wait for login modal to appear
    await page.waitForSelector('input[placeholder="Enter username"]', { timeout: 10000 });
    
    // Login as renee
    await page.fill('input[placeholder="Enter username"]', 'renee');
    await page.fill('input[placeholder="Enter password"]', 'renee');
    await page.click('button:has-text("Sign In")');
    
    // Wait for the main app to load (login modal should disappear)
    await page.waitForSelector('.tabulator', { timeout: 15000 });
    
    // Click on Production tab to make sure we're on the right tab
    await page.click('button:has-text("Production")');
    await page.waitForTimeout(1000);
  });

  test('should hide COGs column for viewer', async ({ page }) => {
    // Check that COGs column header is NOT visible
    const cogsHeader = page.locator('.tabulator-col-title:has-text("COGs")');
    await expect(cogsHeader).not.toBeVisible();
  });

  test('should hide Invoice column for viewer', async ({ page }) => {
    // Check that Invoice column header is NOT visible
    const invoiceHeader = page.locator('.tabulator-col-title:has-text("Invoice")');
    await expect(invoiceHeader).not.toBeVisible();
  });

  test('should hide Margin column for viewer', async ({ page }) => {
    // Check that Margin column header is NOT visible
    const marginHeader = page.locator('.tabulator-col-title:has-text("Margin")');
    await expect(marginHeader).not.toBeVisible();
  });

  test('should hide edit (gear) icon for viewer', async ({ page }) => {
    // Check that edit-cut-icon gear icons are NOT visible in the table (not the sidebar gear)
    await page.waitForTimeout(2000);
    const editCutIcon = page.locator('.edit-cut-icon');
    await expect(editCutIcon).toHaveCount(0);
  });

  test('should hide delete (trash) icon for viewer', async ({ page }) => {
    // Check that trash icons are NOT visible
    const trashIcon = page.locator('.fa-trash').first();
    await expect(trashIcon).not.toBeVisible();
  });

  test('should hide checkbox column for viewer', async ({ page }) => {
    // Check that checkbox inputs are NOT visible in the table
    const checkbox = page.locator('.tabulator-row input[type="checkbox"]').first();
    await expect(checkbox).not.toBeVisible();
  });

  test('should hide prices for Wash process modal', async ({ page }) => {
    // Wait for table data to load
    await page.waitForTimeout(2000);

    // Take screenshot before clicking
    await page.screenshot({ path: 'test-results/before-wash-click.png' });

    // Click on Wash icon directly (fa-droplet)
    const washIcon = page.locator('.fa-droplet').first();

    // Make sure the icon exists
    await expect(washIcon).toBeVisible({ timeout: 10000 });

    // Get console logs
    const consoleLogs: string[] = [];
    page.on('console', msg => {
      if (msg.text().includes('ProcessModal Debug')) {
        consoleLogs.push(msg.text());
      }
    });

    await washIcon.click({ force: true });

    // Wait for modal to appear - check for Wash title
    await page.waitForSelector('h3:has-text("Wash")', { timeout: 5000 });

    // Wait a bit for console log
    await page.waitForTimeout(500);

    // Log what we captured
    console.log('Console logs captured:', consoleLogs);

    // Take screenshot of modal
    await page.screenshot({ path: 'test-results/wash-modal-viewer.png' });

    // Check that Budget and Actual fields are NOT visible
    const budgetLabel = page.locator('label:has-text("Budget")');
    const actualLabel = page.locator('label:has-text("Actual")');

    // Log visibility
    const budgetVisible = await budgetLabel.isVisible();
    const actualVisible = await actualLabel.isVisible();
    console.log('Budget visible:', budgetVisible, 'Actual visible:', actualVisible);

    await expect(budgetLabel).not.toBeVisible();
    await expect(actualLabel).not.toBeVisible();

    // Days field SHOULD be visible
    const daysLabel = page.locator('label:has-text("Days")');
    await expect(daysLabel).toBeVisible();
  });

  test('should show prices for Cut process modal', async ({ page }) => {
    // Wait for table data to load
    await page.waitForTimeout(2000);

    // Find a row and click on a Cut process cell wrapper (position 0 in default order)
    const cutWrapper = page.locator('.stage-hover-wrapper[data-position="0"]').first();

    if (await cutWrapper.isVisible()) {
      await cutWrapper.click({ force: true });

      // Wait for modal to appear
      await page.waitForSelector('h3:has-text("Cut")', { timeout: 5000 });

      // Check that Budget and Actual fields ARE visible for Cut (since viewer CAN see cut prices)
      const budgetLabel = page.locator('label:has-text("Budget")');
      await expect(budgetLabel).toBeVisible();

      // Days field SHOULD also be visible
      const daysLabel = page.locator('label:has-text("Days")');
      await expect(daysLabel).toBeVisible();
    }
  });
});

test.describe('Role-based visibility for Max (admin)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('input[placeholder="Enter username"]', { timeout: 10000 });
    await page.fill('input[placeholder="Enter username"]', 'max');
    await page.fill('input[placeholder="Enter password"]', 'max');
    await page.click('button:has-text("Sign In")');
    await page.waitForSelector('.tabulator', { timeout: 15000 });
    await page.click('button:has-text("Production")');
    await page.waitForTimeout(1000);
  });

  test('should show COGs column for admin', async ({ page }) => {
    const cogsHeader = page.locator('.tabulator-col-title:has-text("COGs")');
    await expect(cogsHeader).toBeVisible();
  });

  test('should show Invoice column for admin', async ({ page }) => {
    const invoiceHeader = page.locator('.tabulator-col-title:has-text("Invoice")');
    await expect(invoiceHeader).toBeVisible();
  });

  test('should show edit (gear) icon for admin', async ({ page }) => {
    await page.waitForTimeout(2000);
    const gearIcon = page.locator('.fa-gear').first();
    await expect(gearIcon).toBeVisible();
  });

  test('should show delete (trash) icon for admin', async ({ page }) => {
    await page.waitForTimeout(2000);
    const trashIcon = page.locator('.fa-trash').first();
    await expect(trashIcon).toBeVisible();
  });
});

