/** Shared by the specs: sign in, create a lead, fill the company settings. */
import { expect, type Page } from '@playwright/test';
import { OWNER } from './owner.ts';

export async function signIn(page: Page) {
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Email' }).fill(OWNER.email);
    await page.getByRole('textbox', { name: 'Password' }).fill(OWNER.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Proposals' }).first()).toBeVisible();
}

export async function addLead(page: Page, name: string) {
    await page.goto('/pipeline');
    await page.getByRole('button', { name: 'Add lead' }).click();
    await page.getByRole('textbox', { name: 'Business name' }).fill(name);
    await page.getByRole('button', { name: 'Save lead' }).click();
    await page.getByRole('link', { name }).first().click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

/** Invoices cannot be issued without the sender's details; set through the API, as the browser session. */
export async function fillCompanySettings(page: Page) {
    const { csrf } = await (await page.request.get('/api/auth/me')).json();
    const res = await page.request.put('/api/settings', {
        headers: { 'x-csrf-token': csrf },
        data: {
            legal_name: 'Example Web Studio', street: 'Example Lane 1', postal_code: '1000', city: 'Exampletown',
            iban: 'AT611904300234573201', vat_regime: 'small_business', tax_number: '00 000/0000',
        },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
}
