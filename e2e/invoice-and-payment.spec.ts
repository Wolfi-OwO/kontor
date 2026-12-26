/** UC-10 */
import { expect, test } from '@playwright/test';
import { addLead, fillCompanySettings, signIn } from './common.ts';

test('a draft invoice is issued and paid', async ({ page }) => {
    await signIn(page);
    await fillCompanySettings(page);
    await addLead(page, 'Tischlerei Example');
    // Austrian invoices need the customer's address
    await page.getByRole('button', { name: 'Add address' }).click();
    await page.getByRole('textbox', { name: 'Street and number' }).fill('Example Road 2');
    await page.getByRole('textbox', { name: 'Postcode' }).fill('1000');
    await page.getByRole('textbox', { name: 'City' }).fill('Exampletown');
    await page.getByRole('button', { name: 'Save address' }).click();
    await expect(page.getByRole('button', { name: 'Edit address' })).toBeVisible();

    await page.goto('/invoices/new');
    await page.getByRole('combobox', { name: 'Customer (from your leads)' }).click();
    await page.getByRole('option', { name: 'Tischlerei Example' }).click();
    await page.getByLabel('Service from').fill('2026-01-15');
    await page.getByRole('textbox', { name: 'Description' }).fill('Website');
    await page.getByRole('textbox', { name: 'Unit net, EUR' }).fill('600');
    await page.getByRole('button', { name: 'Save draft' }).click();

    await page.getByRole('button', { name: 'Issue invoice' }).click();
    await expect(page.getByRole('button', { name: 'Mark as sent' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Payment received today, EUR' }).fill('600');
    await page.getByRole('textbox', { name: 'Payment received today, EUR' }).press('Enter');
    await expect(page.getByRole('button', { name: /receipt/i })).toBeVisible();
});
