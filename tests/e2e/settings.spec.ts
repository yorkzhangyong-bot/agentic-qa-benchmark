// spec: results/plan.md
// seed: tests/e2e/seed.spec.ts

import { test, expect, Page } from '@playwright/test';

const ALICE_BIO = 'QA lead. Writes about test strategy and automation.';
const ALICE_IMAGE = 'http://localhost:3000/images/demo-avatar.png';

async function signIn(page: Page, email: string, password = 'Password123!') {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('nav.navbar').getByRole('link', { name: /New Article/ })).toBeVisible();
}

async function signOut(page: Page) {
  await page.goto('/settings');
  await page.getByRole('button', { name: /Or click here to logout\./ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('nav.navbar').getByRole('link', { name: 'Sign up' })).toBeVisible();
}

async function updateSettings(page: Page) {
  await page.getByRole('button', { name: 'Update Settings' }).click();
}

test.describe('Settings', () => {
  test('Settings page prefilled values for alice', async ({ page }) => {
    // 1. Sign in as alice and open /settings.
    await signIn(page, 'alice@example.com');
    await page.goto('/settings');

    // The heading is "Your Settings".
    await expect(page.getByRole('heading', { name: 'Your Settings', level: 1 })).toBeVisible();

    // The fields "URL of profile picture", "Username", "Short bio about you", "Email" and "New Password" are shown, with buttons "Update Settings" and "Or click here to logout.".
    await expect(page.getByPlaceholder('URL of profile picture')).toBeVisible();
    await expect(page.getByPlaceholder('Username')).toBeVisible();
    await expect(page.getByPlaceholder('Short bio about you')).toBeVisible();
    await expect(page.getByPlaceholder('Email')).toBeVisible();
    await expect(page.getByPlaceholder('New Password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Update Settings' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Or click here to logout\./ })).toBeVisible();

    // The fields hold the seeded alice values and "New Password" is empty (FR-018).
    await expect(page.getByPlaceholder('URL of profile picture')).toHaveValue(ALICE_IMAGE);
    await expect(page.getByPlaceholder('Username')).toHaveValue('alice');
    await expect(page.getByPlaceholder('Short bio about you')).toHaveValue(ALICE_BIO);
    await expect(page.getByPlaceholder('Email')).toHaveValue('alice@example.com');
    await expect(page.getByPlaceholder('New Password')).toHaveValue('');
  });

  test('Update bio saves and shows on profile', async ({ page }) => {
    // 1. Sign in as alice, open /settings, change "Short bio about you" to "Testing the bio update flow." and click "Update Settings".
    await signIn(page, 'alice@example.com');
    await page.goto('/settings');
    await page.getByPlaceholder('Short bio about you').fill('Testing the bio update flow.');
    await updateSettings(page);

    // The app opens /profile/alice.
    await expect(page).toHaveURL(/\/profile\/alice$/);

    // The profile shows the new bio "Testing the bio update flow.".
    await expect(page.locator('.profile-page .user-info p')).toHaveText('Testing the bio update flow.');

    // 2. Reload the profile page.
    await page.reload();

    // The new bio persists (SC-008).
    await expect(page.locator('.profile-page .user-info p')).toHaveText('Testing the bio update flow.');

    // 3. Restore the original bio via /settings to leave seed data unchanged.
    await page.goto('/settings');
    await page.getByPlaceholder('Short bio about you').fill(ALICE_BIO);
    await updateSettings(page);

    // The original bio is shown on the profile again.
    await expect(page).toHaveURL(/\/profile\/alice$/);
    await expect(page.locator('.profile-page .user-info p')).toHaveText(ALICE_BIO);
  });

  test('Update profile picture and clear bio/picture to defaults', async ({ page }) => {
    const altImage = 'http://localhost:3000/images/demo-avatar.png?alt';

    // 1. Sign in as alice, open /settings, set "URL of profile picture" to a new URL and click "Update Settings".
    await signIn(page, 'alice@example.com');
    await page.goto('/settings');
    await page.getByPlaceholder('URL of profile picture').fill(altImage);
    await updateSettings(page);

    // The profile page opens and the picture field change is saved.
    await expect(page).toHaveURL(/\/profile\/alice$/);
    await expect(page.locator('.profile-page .user-info img.user-img')).toHaveAttribute('src', altImage);

    // 2. Return to /settings, empty "Short bio about you" and "URL of profile picture", and click "Update Settings".
    await page.goto('/settings');
    await page.getByPlaceholder('Short bio about you').fill('');
    await page.getByPlaceholder('URL of profile picture').fill('');
    await updateSettings(page);

    // The profile opens with no bio shown.
    await expect(page).toHaveURL(/\/profile\/alice$/);
    await expect(page.locator('.profile-page .user-info p')).toHaveText('');

    // The default avatar /assets/default-avatar.svg appears on the profile and next to the username in the header (FR-020).
    await expect(page.locator('.profile-page .user-info img.user-img')).toHaveAttribute(
      'src',
      '/assets/default-avatar.svg',
    );
    await expect(page.locator('nav.navbar img.user-pic')).toHaveAttribute('src', '/assets/default-avatar.svg');

    // 3. Restore alice's seeded bio and picture URL via /settings.
    await page.goto('/settings');
    await page.getByPlaceholder('URL of profile picture').fill(ALICE_IMAGE);
    await page.getByPlaceholder('Short bio about you').fill(ALICE_BIO);
    await updateSettings(page);

    // The profile and header show the seeded bio and picture again.
    await expect(page).toHaveURL(/\/profile\/alice$/);
    await expect(page.locator('.profile-page .user-info p')).toHaveText(ALICE_BIO);
    await expect(page.locator('.profile-page .user-info img.user-img')).toHaveAttribute('src', ALICE_IMAGE);
    await expect(page.locator('nav.navbar img.user-pic')).toHaveAttribute('src', ALICE_IMAGE);
  });

  test('Change username updates profile URL and header', async ({ page }) => {
    const newUsername = `erin${Date.now()}`;

    // 1. Sign in as erin, open /settings, change Username from "erin" to a unique name and click "Update Settings".
    await signIn(page, 'erin@example.com');
    await page.goto('/settings');
    await page.getByPlaceholder('Username').fill(newUsername);
    await updateSettings(page);

    // The app opens /profile/<new username>.
    await expect(page).toHaveURL(new RegExp(`/profile/${newUsername}$`));

    // The profile shows the new username and the header shows the new username next to the avatar (FR-021).
    await expect(page.locator('.profile-page .user-info h4')).toHaveText(newUsername);
    const headerUserLink = page.locator('nav.navbar ul.navbar-nav a.nav-link').last();
    await expect(headerUserLink).toContainText(newUsername);
    await expect(headerUserLink.locator('img.user-pic')).toBeVisible();

    // 2. Reload the page.
    await page.reload();

    // The user remains signed in and the new username persists.
    await expect(page).toHaveURL(new RegExp(`/profile/${newUsername}$`));
    await expect(page.locator('.profile-page .user-info h4')).toHaveText(newUsername);
    await expect(page.locator('nav.navbar ul.navbar-nav a.nav-link').last()).toContainText(newUsername);

    // Restore the seed username for later tests.
    await page.goto('/settings');
    await page.getByPlaceholder('Username').fill('erin');
    await updateSettings(page);
    await expect(page).toHaveURL(/\/profile\/erin$/);
    await expect(page.locator('.profile-page .user-info h4')).toHaveText('erin');
  });

  test('Change password with 8+ characters; old fails and new works', async ({ page }) => {
    // 1. Sign in as erin, open /settings, enter a new password of at least 8 characters in "New Password" and click "Update Settings".
    await signIn(page, 'erin@example.com');
    await page.goto('/settings');
    await page.getByPlaceholder('New Password').fill('NewPassword123!');
    await updateSettings(page);

    // The app opens /profile/erin (saving succeeds).
    await expect(page).toHaveURL(/\/profile\/erin$/);

    // 2. Sign out and try to sign in with erin@example.com and the old password "Password123!".
    await signOut(page);
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('erin@example.com');
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    // The page shows "credentials invalid" and stays on /login.
    await expect(page.locator('.error-messages')).toContainText('credentials invalid');
    await expect(page).toHaveURL(/\/login$/);

    // 3. Sign in with erin@example.com and "NewPassword123!".
    await signIn(page, 'erin@example.com', 'NewPassword123!');

    // The user signs in and lands on the home page with "erin" in the header (FR-022).
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('nav.navbar')).toContainText('erin');

    // 4. Open /settings and change the password back to "Password123!" to restore seed data.
    await page.goto('/settings');
    await page.getByPlaceholder('New Password').fill('Password123!');
    await updateSettings(page);

    // Saving succeeds; restoring seed data.
    await expect(page).toHaveURL(/\/profile\/erin$/);
  });

  test('Settings validation errors and unchanged data', async ({ page }) => {
    // 1. Sign in as alice, open /settings, enter a 5-character New Password "abcde" and click "Update Settings".
    await signIn(page, 'alice@example.com');
    await page.goto('/settings');
    const passwordField = page.getByPlaceholder('New Password');
    const emailField = page.getByPlaceholder('Email');
    const usernameField = page.getByPlaceholder('Username');
    const errors = page.locator('.error-messages');
    await passwordField.fill('abcde');
    await updateSettings(page);

    // The page shows "password must be at least 8 characters long" and stays on /settings (FR-023).
    await expect(errors).toContainText('password must be at least 8 characters long');
    await expect(page).toHaveURL(/\/settings$/);

    // 2. Empty the Email field and click "Update Settings".
    await passwordField.fill('');
    await emailField.fill('');
    await updateSettings(page);

    // The page shows "email can't be blank" and stays on /settings.
    await expect(errors).toContainText("email can't be blank");
    await expect(page).toHaveURL(/\/settings$/);

    // 3. Enter "not-an-email" as Email and click "Update Settings".
    await emailField.fill('not-an-email');
    await updateSettings(page);

    // The page shows "email is invalid" and stays on /settings.
    await expect(errors).toContainText('email is invalid');
    await expect(page).toHaveURL(/\/settings$/);

    // 4. Enter three spaces in Username and click "Update Settings".
    await emailField.fill('alice@example.com');
    await usernameField.fill('   ');
    await updateSettings(page);

    // The page shows "username can't be blank" and stays on /settings.
    await expect(errors).toContainText("username can't be blank");
    await expect(page).toHaveURL(/\/settings$/);

    // 5. Set Username to "bob" (taken) and click "Update Settings".
    await usernameField.fill('bob');
    await updateSettings(page);

    // The page shows "username has already been taken" and stays on /settings.
    await expect(errors).toContainText('username has already been taken');
    await expect(page).toHaveURL(/\/settings$/);

    // 6. Set Username back to "alice" and Email to "bob@example.com" (taken), then click "Update Settings".
    await usernameField.fill('alice');
    await emailField.fill('bob@example.com');
    await updateSettings(page);

    // The page shows "email has already been taken" and stays on /settings.
    await expect(errors).toContainText('email has already been taken');
    await expect(page).toHaveURL(/\/settings$/);

    // 7. Reload /settings and check the displayed values; sign out and sign in again as alice@example.com / Password123!, and check the Global Feed.
    await page.reload();

    // Alice's values are unchanged (username alice, email alice@example.com, seeded bio and picture).
    await expect(page.getByPlaceholder('Username')).toHaveValue('alice');
    await expect(page.getByPlaceholder('Email')).toHaveValue('alice@example.com');
    await expect(page.getByPlaceholder('Short bio about you')).toHaveValue(ALICE_BIO);
    await expect(page.getByPlaceholder('URL of profile picture')).toHaveValue(ALICE_IMAGE);

    // Sign-in still works with Password123!.
    await signOut(page);
    await signIn(page, 'alice@example.com', 'Password123!');
    await expect(page.locator('nav.navbar')).toContainText('alice');

    // The Global Feed still lists 24 articles (SC-004).
    let total = 0;
    for (const p of [1, 2, 3]) {
      await page.goto(p === 1 ? '/' : `/?page=${p}`);
      await expect(page.locator('app-article-preview').first()).toBeVisible();
      total += await page.locator('app-article-preview').count();
    }
    expect(total).toBe(24);
  });

  test('Saving with empty New Password keeps current password', async ({ page }) => {
    // 1. Sign in as alice, open /settings, leave New Password empty, change the bio to "Temporary bio" and click "Update Settings".
    await signIn(page, 'alice@example.com');
    await page.goto('/settings');
    await expect(page.getByPlaceholder('New Password')).toHaveValue('');
    await page.getByPlaceholder('Short bio about you').fill('Temporary bio');
    await updateSettings(page);

    // The profile opens with the new bio.
    await expect(page).toHaveURL(/\/profile\/alice$/);
    await expect(page.locator('.profile-page .user-info p')).toHaveText('Temporary bio');

    // 2. Sign out and sign in as alice@example.com with Password123!.
    await signOut(page);
    await signIn(page, 'alice@example.com', 'Password123!');

    // Sign-in succeeds (FR-022).
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('nav.navbar')).toContainText('alice');

    // 3. Restore the original bio via /settings.
    await page.goto('/settings');
    await page.getByPlaceholder('Short bio about you').fill(ALICE_BIO);
    await updateSettings(page);

    // The profile shows the original bio again.
    await expect(page).toHaveURL(/\/profile\/alice$/);
    await expect(page.locator('.profile-page .user-info p')).toHaveText(ALICE_BIO);
  });
});
