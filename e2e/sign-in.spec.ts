/** UC-01 */
import { expect, test } from '@playwright/test';
import { signIn } from './common.ts';

test('a wrong password is refused and the right one opens the workspace', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('textbox', { name: 'Email' }).fill('owner@example.test');
    await page.getByRole('textbox', { name: 'Password' }).fill('wrong password here');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Proposals' })).toHaveCount(0);
    await signIn(page);
});
