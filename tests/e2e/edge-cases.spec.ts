// spec: results/plan.md
// seed: tests/e2e/seed.spec.ts

import { test, expect, Page } from '@playwright/test';

async function signIn(page: Page, email = 'alice@example.com', password = 'Password123!') {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('nav.navbar').getByRole('link', { name: /New Article/ })).toBeVisible();
}

async function openArticleByTitle(page: Page, title: string) {
  for (let p = 1; p <= 3; p++) {
    await page.goto(p === 1 ? '/' : `/?page=${p}`);
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const heading = page.getByRole('heading', { name: title, exact: true });
    if ((await heading.count()) > 0) {
      await heading.first().click();
      await expect(page).toHaveURL(/\/article\//);
      await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
      return;
    }
  }
  throw new Error(`Article "${title}" was not found in the Global Feed`);
}

async function fillEditor(page: Page, title: string, description: string, body: string) {
  await page.getByPlaceholder('Article Title').fill(title);
  await page.getByPlaceholder("What's this article about?").fill(description);
  await page.getByPlaceholder('Write your article (in markdown)').fill(body);
}

async function addEditorTag(page: Page, tag: string) {
  const tagInput = page.getByPlaceholder('Enter tags');
  await tagInput.fill(tag);
  await tagInput.press('Enter');
  await expect(tagInput).toHaveValue('');
}

async function expectDatesNewestFirst(page: Page) {
  const times = (await page.locator('app-article-preview .date').allTextContents()).map(d => Date.parse(d.trim()));
  expect(times.length).toBeGreaterThan(0);
  for (let i = 0; i < times.length - 1; i++) {
    expect(times[i]).toBeGreaterThanOrEqual(times[i + 1]);
  }
}

test.describe('Error Handling, Edge Cases and Non-Functional Checks', () => {
  test('Form errors appear as a list above the form and keep typed values', async ({ page }) => {
    // 1. Open /register, type Username "bad-email-user", Email "not-an-email", Password "secret" and click "Sign up".
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill('bad-email-user');
    await page.getByRole('textbox', { name: 'Email' }).fill('not-an-email');
    await page.getByRole('textbox', { name: 'Password' }).fill('secret');
    await page.getByRole('button', { name: 'Sign up' }).click();

    // A list of errors appears above the form with the line "email is invalid".
    const registerErrors = page.locator('.error-messages');
    await expect(registerErrors).toContainText('email is invalid');
    await expect(registerErrors.locator('li')).toHaveText(['email is invalid']);
    const registerErrorBox = await registerErrors.boundingBox();
    const registerFormBox = await page.locator('form').boundingBox();
    expect(registerErrorBox).not.toBeNull();
    expect(registerFormBox).not.toBeNull();
    expect(registerErrorBox!.y).toBeLessThan(registerFormBox!.y);

    // Username, Email and Password still contain the typed values (FR-073).
    await expect(page.getByRole('textbox', { name: 'Username' })).toHaveValue('bad-email-user');
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('not-an-email');
    await expect(page.getByRole('textbox', { name: 'Password' })).toHaveValue('secret');

    // 2. Open /login, type Email "not-an-email", Password "secret" and click "Sign in".
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'Email' }).fill('not-an-email');
    await page.getByRole('textbox', { name: 'Password' }).fill('secret');
    await page.getByRole('button', { name: 'Sign in' }).click();

    // The error "email is invalid" appears above the form and the typed values stay in the fields.
    const loginErrors = page.locator('.error-messages');
    await expect(loginErrors).toContainText('email is invalid');
    const loginErrorBox = await loginErrors.boundingBox();
    const loginFormBox = await page.locator('form').boundingBox();
    expect(loginErrorBox).not.toBeNull();
    expect(loginFormBox).not.toBeNull();
    expect(loginErrorBox!.y).toBeLessThan(loginFormBox!.y);
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('not-an-email');
    await expect(page.getByRole('textbox', { name: 'Password' })).toHaveValue('secret');
  });

  test('Whitespace-only sign-up fields enable button but are rejected', async ({ page }) => {
    // 1. Open /register, type spaces into Username, a unique email and "Password123!" into Password.
    await page.goto('/register');
    await page.getByRole('textbox', { name: 'Username' }).fill('   ');
    await page.getByRole('textbox', { name: 'Email' }).fill(`spaces-only-${Date.now()}@example.com`);
    await page.getByRole('textbox', { name: 'Password' }).fill('Password123!');

    // The "Sign up" button is enabled because the fields contain text.
    await expect(page.getByRole('button', { name: 'Sign up' })).toBeEnabled();

    // 2. Click "Sign up".
    await page.getByRole('button', { name: 'Sign up' }).click();

    // The page shows "username can't be blank" and stays on /register (Edge Cases, FR-009).
    await expect(page.locator('.error-messages')).toContainText("username can't be blank");
    await expect(page).toHaveURL(/\/register$/);
  });

  test('HTML script tags in article body are not executed but Markdown still renders', async ({ page }) => {
    const title = `XSS safety test ${Date.now()}`;

    // 1. Sign in and create an article with body containing a script tag that would set window.__xss = true plus Markdown "**bold**" text; publish it.
    await signIn(page);
    await page.goto('/editor');
    await fillEditor(page, title, 'XSS check', '**bold** <script>window.__xss = true</script>');
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The article page opens and shows bold text for "bold".
    await expect(page).toHaveURL(/\/article\//);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(page.locator('.article-content strong')).toHaveText('bold');
    await expect(page.locator('.article-content script')).toHaveCount(0);

    // 2. In the browser console/evaluate, check window.__xss.
    const xss = await page.evaluate(() => (window as unknown as { __xss?: boolean }).__xss);

    // window.__xss is undefined (the script tag was not run), while the rest of the body is rendered (FR-044).
    expect(xss).toBeUndefined();
    await expect(page.locator('.article-content strong')).toBeVisible();

    // 3. Delete the test article to clean up.
    const deleteButtons = page.getByRole('button', { name: /Delete Article/ });
    await expect(deleteButtons).toHaveCount(2);
    await deleteButtons.first().click();

    // The article is deleted and the home page opens.
    await expect(page).toHaveURL(/\/$/);
  });

  test('Duplicate tag typed in editor is added once and preview tags are alphabetical', async ({ page }) => {
    // 1. Sign in and open /editor, enter title "Tag order test", description "Tag order", body "Body", add tags "zebra", "testing", "automation" (each followed by Enter).
    await signIn(page);
    await page.goto('/editor');
    await fillEditor(page, 'Tag order test', 'Tag order', 'Body');
    await addEditorTag(page, 'zebra');
    await addEditorTag(page, 'testing');
    await addEditorTag(page, 'automation');

    // All three tags appear below the tag field.
    const editorTags = page.locator('.editor-page .tag-list .tag-pill');
    await expect(editorTags).toHaveCount(3);
    await expect(editorTags.filter({ hasText: 'zebra' })).toHaveCount(1);
    await expect(editorTags.filter({ hasText: 'testing' })).toHaveCount(1);
    await expect(editorTags.filter({ hasText: 'automation' })).toHaveCount(1);

    // 2. Attempt to add "zebra" again, then publish.
    await addEditorTag(page, 'zebra');
    await expect(editorTags).toHaveCount(3);
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The article page opens and contains the tags zebra, testing and automation.
    await expect(page).toHaveURL(/\/article\//);
    await expect(page.getByRole('heading', { name: 'Tag order test', level: 1 })).toBeVisible();
    const articleTags = page.locator('.article-content ul.tag-list li');
    await expect(articleTags).toHaveCount(3);
    await expect(articleTags.filter({ hasText: 'zebra' })).toHaveCount(1);
    await expect(articleTags.filter({ hasText: 'testing' })).toHaveCount(1);
    await expect(articleTags.filter({ hasText: 'automation' })).toHaveCount(1);

    // The duplicate zebra was added only once (Edge Cases, FR-048).
    await expect(articleTags.filter({ hasText: /^zebra$/ })).toHaveCount(1);

    // 3. Open the home page and find "Tag order test" in the Global Feed.
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const preview = page
      .locator('app-article-preview')
      .filter({ has: page.getByRole('heading', { name: 'Tag order test', exact: true }) });
    await expect(preview).toHaveCount(1);

    // Its preview lists the tags alphabetically: "automation", "testing", "zebra" (FR-028, Edge Cases).
    await expect(preview.locator('.tag-list li')).toHaveText(['automation', 'testing', 'zebra']);

    // 4. Open the article and delete it to clean up.
    await preview.getByRole('heading', { name: 'Tag order test', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tag order test', level: 1 })).toBeVisible();
    const deleteButtons = page.getByRole('button', { name: /Delete Article/ });
    await expect(deleteButtons).toHaveCount(2);
    await deleteButtons.first().click();

    // The deletion succeeds and opens the home page.
    await expect(page).toHaveURL(/\/$/);
  });

  test('Missing article, profile and unknown address handling', async ({ page }) => {
    // 1. Signed out, open http://localhost:4200/article/does-not-exist.
    await page.goto('/article/does-not-exist');

    // The page renders the header and footer (known upstream behaviour: no error message is required).
    await expect(page.locator('nav.navbar')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();

    // 2. Open http://localhost:4200/profile/nobody.
    await page.goto('/profile/nobody');

    // The page renders the header and footer without crashing.
    await expect(page.locator('nav.navbar')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();

    // 3. Open http://localhost:4200/no-such-page.
    await page.goto('/no-such-page');

    // The page renders the header and footer without crashing.
    await expect(page.locator('nav.navbar')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();
  });

  test('No requests to external hosts across key flows (offline readiness)', async ({ page }) => {
    const externalRequests: string[] = [];
    const allowedOrigins = new Set(['http://localhost:4200', 'http://localhost:3000']);
    page.on('request', request => {
      const url = new URL(request.url());
      if ((url.protocol === 'http:' || url.protocol === 'https:') && !allowedOrigins.has(url.origin)) {
        externalRequests.push(request.url());
      }
    });

    // 1. Enable network request monitoring, then signed out visit /, /tag/playwright, an article page, /profile/alice, /login and /register.
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();

    await page.goto('/tag/playwright');
    await expect(page.locator('app-article-preview').first()).toBeVisible();

    await openArticleByTitle(page, 'Flaky tests: a field guide');
    await expect(page.locator('app-article-meta img').first()).toBeVisible();

    await page.goto('/profile/alice');
    await expect(page.locator('.profile-page .user-info img.user-img')).toBeVisible();

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();

    await page.goto('/register');
    await expect(page.getByRole('heading', { name: 'Sign up', level: 1 })).toBeVisible();

    // No network request is made to a host other than localhost:4200 or localhost:3000 (SC-010).
    // Images, icons and fonts all load from the local app/API hosts.
    expect(externalRequests).toEqual([]);

    // 2. Sign in as alice and visit /settings, /editor and /?feed=following while monitoring requests.
    await signIn(page);

    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Your Settings', level: 1 })).toBeVisible();

    await page.goto('/editor');
    await expect(page.getByPlaceholder('Article Title')).toBeVisible();

    await page.goto('/?feed=following');
    await expect(page.locator('app-article-preview').first()).toBeVisible();

    // Still no request is made to any other host.
    expect(externalRequests).toEqual([]);
  });

  test('Article lists are ordered newest first by preview dates', async ({ page }) => {
    // 1. Signed out, open the Global Feed and read the dates shown in the first page's article previews.
    await page.goto('/');
    await expect(page.locator('app-article-preview')).toHaveCount(10);

    // Dates are in non-increasing order (newest first) from top to bottom (SC-009).
    await expectDatesNewestFirst(page);

    // 2. Sign in as alice and view Your Feed, /tag/testing, /profile/alice (My Posts) and /profile/alice/favorites.
    await signIn(page);

    await page.goto('/?feed=following');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await expectDatesNewestFirst(page);

    await page.goto('/tag/testing');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await expectDatesNewestFirst(page);

    await page.goto('/profile/alice');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await expectDatesNewestFirst(page);

    await page.goto('/profile/alice/favorites');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await expectDatesNewestFirst(page);
  });
});
