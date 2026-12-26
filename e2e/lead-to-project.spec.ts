/** UC-04, UC-07, UC-09 */
import { expect, test } from '@playwright/test';
import { addLead, signIn } from './common.ts';

test('a lead gets a proposal, which once accepted becomes a project', async ({ page }) => {
    await signIn(page);
    await addLead(page, 'Gasthof Example');
    await page.getByRole('button', { name: 'Create proposal' }).click();
    await expect(page).toHaveURL(/\/proposals\/.+/);
    await page.getByRole('button', { name: 'Add price line' }).click();
    await page.getByRole('textbox', { name: 'Item description' }).fill('Website');
    await page.getByRole('textbox', { name: 'Unit price' }).fill('600');
    await page.getByRole('textbox', { name: 'Unit price' }).blur();
    await page.getByRole('button', { name: 'Approve' }).click();
    await page.getByRole('button', { name: 'Mark accepted' }).click();
    await expect(page).toHaveURL(/\/projects\/.+/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Gasthof Example');
});
