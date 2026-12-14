// spec: results/plan.md
// seed: tests/e2e/seed.spec.ts

import { test, expect, Page } from '@playwright/test';

async function signIn(page: Page, email: string, password = 'Password123!') {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('nav.navbar').getByRole('link', { name: /New Article/ })).toBeVisible();
}

test.describe('Authentication, Sign Up, Sign In and Sign Out', () => {
  test('Sign up page structure and disabled button', async ({ page }) => {
    // 1. Open http://localhost:4200/register signed out.
    await page.goto('/register');

    // The heading is "Sign up".
    await expect(page.getByRole('heading', { name: 'Sign up', level: 1 })).toBeVisible();

    // A "Have an account?" link points to /login.
    await expect(page.getByRole('link', { name: 'Have an account?' })).toHaveAttribute('href', '/login');

    // Fields "Username", "Email" and "Password" are shown.
    await expect(page.getByRole('textbox', { name: 'Username' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();

    // The "Sign up" button is disabled.
    await expect(page.getByRole('button', { name: 'Sign up' })).toBeDisabled();

    // 2. Type into only Username and Email.
    await page.getByRole('textbox', { name: 'Username' }).fill('only-two-fields');
    await page.getByRole('textbox', { name: 'Email' }).fill('only-two-fields@example.com');

    // The "Sign up" button remains disabled.
    await expect(page.getByRole('button', { name: 'Sign up' })).toBeDisabled();

    // 3. Type into Password as well.
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');

    // The "Sign up" button becomes enabled.
    await expect(page.getByRole('button', { name: 'Sign up' })).toBeEnabled();
  });

  test('Sign up new user and land on home page signed in', async ({ page }) => {
    const ts = Date.now();
    const username = `tester${ts}`;
    const email = `tester${ts}@example.com`;

    // 1. Open /register and fill Username with a unique name, Email with a unique address and Password with "Password123!".
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill(username);
    await page.getByRole('textbox', { name: 'Email' }).fill(email);
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');

    // The "Sign up" button is enabled.
    await expect(page.getByRole('button', { name: 'Sign up' })).toBeEnabled();

    // 2. Click "Sign up" and wait for navigation.
    await page.getByRole('button', { name: 'Sign up' }).click();

    // The address becomes / with "Global Feed" selected.
    await expect(page).toHaveURL(/\/$/);
    const tabs = page.locator('.feed-toggle li:not([hidden]) .nav-link');
    await expect(tabs).toHaveText(['Your Feed', 'Global Feed']);
    await expect(tabs.nth(1)).toHaveClass(/active/);

    // The header shows "Home", "New Article", "Settings" and the new username next to an avatar, in that order (FR-002).
    const header = page.locator('nav.navbar');
    const navLinks = header.locator('ul.navbar-nav a.nav-link');
    await expect(navLinks).toHaveCount(4);
    await expect(navLinks.nth(0)).toHaveText('Home');
    await expect(navLinks.nth(1)).toHaveText('New Article');
    await expect(navLinks.nth(2)).toHaveText('Settings');
    await expect(navLinks.nth(3)).toContainText(username);
    await expect(navLinks.nth(3).locator('img.user-pic')).toBeVisible();

    // The banner is not shown to signed-in users (FR-003).
    await expect(page.locator('.home-page .banner')).toHaveCount(0);

    // "New Article" links to /editor, "Settings" to /settings, and the username to /profile/<username>.
    await expect(navLinks.nth(1)).toHaveAttribute('href', '/editor');
    await expect(navLinks.nth(2)).toHaveAttribute('href', '/settings');
    await expect(navLinks.nth(3)).toHaveAttribute('href', `/profile/${username}`);
  });

  test('Sign in page structure, disabled button and successful sign in', async ({ page }) => {
    // 1. Open http://localhost:4200/login signed out.
    await page.goto('/login');

    // The heading is "Sign in", with a "Need an account?" link to /register, fields "Email" and "Password", and a disabled "Sign in" button.
    await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Need an account?' })).toHaveAttribute('href', '/register');
    await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Password' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeDisabled();

    // 2. Enter alice@example.com and Password123!.
    await page.getByRole('textbox', { name: 'Email' }).fill('alice@example.com');
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');

    // The "Sign in" button becomes enabled.
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();

    // 3. Click "Sign in".
    await page.getByRole('button', { name: 'Sign in' }).click();

    // The app lands on / with "Global Feed" selected.
    await expect(page).toHaveURL(/\/$/);
    const tabs = page.locator('.feed-toggle li:not([hidden]) .nav-link');
    await expect(tabs).toHaveText(['Your Feed', 'Global Feed']);
    await expect(tabs.nth(1)).toHaveClass(/active/);

    // The header shows "alice" and the signed-in header links "Home", "New Article", "Settings".
    const header = page.locator('nav.navbar');
    await expect(header).toContainText('alice');
    const navLinks = header.locator('ul.navbar-nav a.nav-link');
    await expect(navLinks.nth(0)).toHaveText('Home');
    await expect(navLinks.nth(1)).toHaveText('New Article');
    await expect(navLinks.nth(2)).toHaveText('Settings');

    // No banner is shown.
    await expect(page.locator('.home-page .banner')).toHaveCount(0);

    // The feed tabs are "Your Feed" and "Global Feed".
    await expect(tabs).toHaveText(['Your Feed', 'Global Feed']);

    // 4. Reload the page.
    await page.reload();

    // The user is still signed in: the header still shows "alice" (FR-014).
    await expect(page.locator('nav.navbar')).toContainText('alice');
    await expect(page.locator('nav.navbar').getByRole('link', { name: /New Article/ })).toBeVisible();
  });

  test('Sign out from settings and stay signed out after reload', async ({ page }) => {
    // 1. Sign in as alice@example.com / Password123! and open /settings.
    await signIn(page, 'alice@example.com');
    await page.goto('/settings');

    // The settings page shows the "Your Settings" heading and the "Or click here to logout." button.
    await expect(page.getByRole('heading', { name: 'Your Settings', level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /Or click here to logout\./ })).toBeVisible();

    // 2. Click "Or click here to logout.".
    await page.getByRole('button', { name: /Or click here to logout\./ }).click();

    // The app opens / with the signed-out header showing "Home", "Sign in", "Sign up".
    await expect(page).toHaveURL(/\/$/);
    const navLinks = page.locator('nav.navbar ul.navbar-nav a.nav-link');
    await expect(navLinks).toHaveCount(3);
    await expect(navLinks.nth(0)).toHaveText('Home');
    await expect(navLinks.nth(1)).toHaveText('Sign in');
    await expect(navLinks.nth(2)).toHaveText('Sign up');

    // The banner with the Conduit logo is shown.
    await expect(page.locator('.home-page .banner img[alt="Conduit"]')).toBeVisible();

    // Only the "Global Feed" tab is shown.
    await expect(page.locator('.feed-toggle li:not([hidden]) .nav-link')).toHaveCount(1);
    await expect(page.locator('.feed-toggle li:not([hidden]) .nav-link').first()).toHaveText('Global Feed');

    // 3. Reload the page.
    await page.reload();

    // The user is still signed out with the signed-out header.
    await expect(page.locator('nav.navbar ul.navbar-nav a.nav-link')).toHaveCount(3);
    await expect(page.locator('nav.navbar')).not.toContainText('alice');
    await expect(page.locator('nav.navbar').getByRole('link', { name: 'Sign in' })).toBeVisible();
  });

  test('Invalid sign-in credentials and invalid email', async ({ page }) => {
    // 1. Open /login, enter alice@example.com and a wrong password, and click "Sign in".
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('alice@example.com');
    await page.getByRole('textbox', { name: 'Password' }).fill('WrongPass123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    // The page shows "credentials invalid" above the form.
    await expect(page.locator('.error-messages')).toContainText('credentials invalid');

    // The address stays /login.
    await expect(page).toHaveURL(/\/login$/);

    // The values typed stay in the form (FR-073).
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('alice@example.com');
    await expect(page.getByRole('textbox', { name: 'Password' })).toHaveValue('WrongPass123!');

    // 2. Open /login, enter an unknown email and Password123!, then click "Sign in".
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('nobody@example.com');
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    // The page shows "credentials invalid" and stays on /login.
    await expect(page.locator('.error-messages')).toContainText('credentials invalid');
    await expect(page).toHaveURL(/\/login$/);

    // 3. Open /login, enter "not-an-email" and Password123!, then click "Sign in".
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('not-an-email');
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign in' }).click();

    // The page shows "email is invalid" and stays on /login (FR-013).
    await expect(page.locator('.error-messages')).toContainText('email is invalid');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('Sign up validation: invalid email, duplicate username/email and spaces-only', async ({ page }) => {
    const ts = Date.now();

    // 1. Open /register, fill Username with a unique name, Email with "not-an-email" and Password with "Password123!", then click "Sign up".
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill(`invalid-email-${ts}`);
    await page.getByRole('textbox', { name: 'Email' }).fill('not-an-email');
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign up' }).click();

    // The page shows "email is invalid" and stays on /register.
    await expect(page.locator('.error-messages')).toContainText('email is invalid');
    await expect(page).toHaveURL(/\/register$/);

    // The typed Username, Email and Password values are still in the form.
    await expect(page.getByRole('textbox', { name: 'Username' })).toHaveValue(`invalid-email-${ts}`);
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('not-an-email');
    await expect(page.getByRole('textbox', { name: 'Password' })).toHaveValue('Password123!');

    // 2. Open /register, fill Username with "alice", Email with a new unique address, Password with "Password123!", and click "Sign up".
    const dupUsernameEmail = `dup-username-${ts}@example.com`;
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill('alice');
    await page.getByRole('textbox', { name: 'Email' }).fill(dupUsernameEmail);
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign up' }).click();

    // The page shows "username has already been taken" and stays on /register.
    await expect(page.locator('.error-messages')).toContainText('username has already been taken');
    await expect(page).toHaveURL(/\/register$/);

    // No account is created.
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill(dupUsernameEmail);
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.locator('.error-messages')).toContainText('credentials invalid');

    // 3. Open /register, fill Username with a new unique name, Email with "alice@example.com", Password with "Password123!", and click "Sign up".
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill(`dup-email-${ts}`);
    await page.getByRole('textbox', { name: 'Email' }).fill('alice@example.com');
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign up' }).click();

    // The page shows "email has already been taken" and stays on /register.
    await expect(page.locator('.error-messages')).toContainText('email has already been taken');
    await expect(page).toHaveURL(/\/register$/);

    // 4. Open /register, fill Username with three spaces ("   "), a new unique email and a valid password; click "Sign up".
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill('   ');
    await page.getByRole('textbox', { name: 'Email' }).fill(`spaces-username-${ts}@example.com`);
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign up' }).click();

    // The page shows "username can't be blank" and stays on /register.
    await expect(page.locator('.error-messages')).toContainText("username can't be blank");
    await expect(page).toHaveURL(/\/register$/);

    // 5. Open /register, fill Username with a new unique name, a new unique email and Password with three spaces ("   "); click "Sign up".
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill(`spaces-password-${ts}`);
    await page.getByRole('textbox', { name: 'Email' }).fill(`spaces-password-${ts}@example.com`);
    await page.getByRole('textbox', { name: 'Password' }).fill('   ');
    await page.getByRole('button', { name: 'Sign up' }).click();

    // The page shows "password can't be blank" and stays on /register.
    await expect(page.locator('.error-messages')).toContainText("password can't be blank");
    await expect(page).toHaveURL(/\/register$/);

    // 6. After these failed sign-ups, check the Global Feed article count and sign in as alice with Password123!.
    let total = 0;
    for (const p of [1, 2, 3]) {
      await page.goto(p === 1 ? '/' : `/?page=${p}`);
      await expect(page.locator('app-article-preview').first()).toBeVisible();
      total += await page.locator('app-article-preview').count();
    }

    // The Global Feed still has 24 articles and alice still signs in (SC-004).
    expect(total).toBe(24);
    await signIn(page, 'alice@example.com');
    await expect(page.locator('nav.navbar')).toContainText('alice');
  });

  test('Protected routes redirect signed-out visitors to sign-in', async ({ page }) => {
    // 1. Signed out, open http://localhost:4200/settings directly.
    await page.goto('/settings');
    // The app redirects to /login.
    await expect(page).toHaveURL(/\/login$/);

    // 2. Signed out, open http://localhost:4200/editor directly.
    await page.goto('/editor');
    // The app redirects to /login.
    await expect(page).toHaveURL(/\/login$/);

    // 3. Signed out, open an article page and note its /article/<slug>; then open the corresponding /editor/<slug> address directly.
    await page.goto('/');
    await page.getByRole('heading', { name: 'Release notes for testers', exact: true }).click();
    await expect(page).toHaveURL(/\/article\/.+/);
    const slug = new URL(page.url()).pathname.split('/article/')[1];
    await page.goto(`/editor/${slug}`);
    // The app opens /login (FR-017).
    await expect(page).toHaveURL(/\/login$/);

    // 4. Signed out, open http://localhost:4200/?feed=following directly.
    await page.goto('/?feed=following');
    // The app redirects to /login.
    await expect(page).toHaveURL(/\/login$/);
  });
});
