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

async function signOut(page: Page) {
  await page.goto('/settings');
  await page.getByRole('button', { name: /Or click here to logout\./ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('nav.navbar').getByRole('link', { name: 'Sign up' })).toBeVisible();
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

async function fillEditorFields(page: Page, title: string, description: string, body: string) {
  await page.getByPlaceholder('Article Title').fill(title);
  await page.getByPlaceholder("What's this article about?").fill(description);
  await page.getByPlaceholder('Write your article (in markdown)').fill(body);
}

async function addTag(page: Page, tag: string) {
  const tagInput = page.getByPlaceholder('Enter tags');
  await tagInput.fill(tag);
  await tagInput.press('Enter');
  await expect(tagInput).toHaveValue('');
}

async function deleteCurrentArticle(page: Page) {
  const deleteButtons = page.getByRole('button', { name: /Delete Article/ });
  await expect(deleteButtons).toHaveCount(2);
  await deleteButtons.first().click();
  await expect(page).toHaveURL(/\/$/);
}

test.describe('Writing, Editing and Deleting Articles', () => {
  test('Editor page fields and creating an article', async ({ page }) => {
    // 1. Sign in as alice, click "New Article" in the header.
    await signIn(page);
    await page.locator('nav.navbar').getByRole('link', { name: /New Article/ }).click();

    // The address is /editor.
    await expect(page).toHaveURL(/\/editor$/);

    // The editor shows fields "Article Title", "What's this article about?", "Write your article (in markdown)" and "Enter tags", and a "Publish Article" button.
    await expect(page.getByPlaceholder('Article Title')).toBeVisible();
    await expect(page.getByPlaceholder("What's this article about?")).toBeVisible();
    await expect(page.getByPlaceholder('Write your article (in markdown)')).toBeVisible();
    await expect(page.getByPlaceholder('Enter tags')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Publish Article' })).toBeVisible();

    // 2. Fill Title "Zebra tags test", Description "A test article about zebras", Body "# Zebra\n\nThis is **bold** text." and add tags "zebra" then "testing" by typing each and pressing Enter.
    await fillEditorFields(page, 'Zebra tags test', 'A test article about zebras', '# Zebra\n\nThis is **bold** text.');

    // The tags appear below the tag field and the tag input is emptied after each Enter (FR-048).
    await addTag(page, 'zebra');
    await expect(page.locator('.editor-page .tag-list .tag-pill', { hasText: 'zebra' })).toHaveCount(1);
    await addTag(page, 'testing');
    await expect(page.locator('.editor-page .tag-list .tag-pill', { hasText: 'testing' })).toHaveCount(1);
    await expect(page.locator('.editor-page .tag-list .tag-pill')).toHaveCount(2);

    // 3. Click "Publish Article".
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The article page opens at /article/<slug>, where the slug is "Zebra-tags-test-" followed by 8 random characters.
    await expect(page).toHaveURL(/\/article\/Zebra-tags-test-[0-9a-f]{8}$/);
    const articleUrl = page.url();

    // The page shows the title "Zebra tags test", description, rendered Markdown body with bold text, and both tags.
    await expect(page.getByRole('heading', { name: 'Zebra tags test', level: 1 })).toBeVisible();
    await expect(page.locator('.article-page')).toContainText('A test article about zebras');
    await expect(page.locator('.article-content strong')).toHaveText('bold');
    const articleTags = (await page.locator('.article-content ul.tag-list li').allTextContents()).map(t => t.trim());
    expect([...articleTags].sort()).toEqual(['testing', 'zebra']);

    // The author sees "Edit Article" and "Delete Article" both under the title and below the body.
    await expect(page.getByRole('link', { name: /Edit Article/ })).toHaveCount(2);
    await expect(page.getByRole('button', { name: /Delete Article/ })).toHaveCount(2);

    // 4. Open the home page (Global Feed).
    await page.goto('/');

    // "Zebra tags test" is the first article in the Global Feed.
    await expect(page.locator('app-article-preview').first().locator('h1')).toHaveText('Zebra tags test');

    // 5. Open alice's profile "My Posts" tab.
    await page.goto('/profile/alice');

    // "Zebra tags test" is listed first.
    await expect(page.locator('app-article-preview').first().locator('h1')).toHaveText('Zebra tags test');

    // Clean up the created article so the seed data stays unchanged for later tests.
    await page.goto(articleUrl);
    await expect(page.getByRole('heading', { name: 'Zebra tags test', level: 1 })).toBeVisible();
    await deleteCurrentArticle(page);
  });

  test('Editor validation: publishing with all fields empty', async ({ page }) => {
    // 1. Sign in as alice, open /editor and click "Publish Article" with all fields empty.
    await signIn(page);
    await page.goto('/editor');
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The editor shows "title can't be blank", "description can't be blank" and "body can't be blank".
    const errors = page.locator('.error-messages');
    await expect(errors).toContainText("title can't be blank");
    await expect(errors).toContainText("description can't be blank");
    await expect(errors).toContainText("body can't be blank");

    // The address stays /editor.
    await expect(page).toHaveURL(/\/editor$/);

    // No new article is created.
    // 2. Fill only the title "Only title" and click "Publish Article".
    await page.getByPlaceholder('Article Title').fill('Only title');
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The editor shows "description can't be blank" and "body can't be blank".
    await expect(errors).toContainText("description can't be blank");
    await expect(errors).toContainText("body can't be blank");
    await expect(errors).not.toContainText("title can't be blank");
    await expect(page).toHaveURL(/\/editor$/);

    // No new article is created (FR-050).
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Only title', exact: true })).toHaveCount(0);
  });

  test('Tag input edge cases in the editor', async ({ page }) => {
    // 1. Sign in and open /editor. Type "alpha" in "Enter tags" and press Enter.
    await signIn(page);
    await page.goto('/editor');
    const tagInput = page.getByPlaceholder('Enter tags');
    const tagPills = page.locator('.editor-page .tag-list .tag-pill');
    await tagInput.fill('alpha');
    await tagInput.press('Enter');

    // "alpha" is added as a tag below the field and the input is emptied.
    await expect(tagPills.filter({ hasText: 'alpha' })).toHaveCount(1);
    await expect(tagInput).toHaveValue('');

    // 2. Type "alpha" again and press Enter; then type spaces only and press Enter.
    await tagInput.fill('alpha');
    await tagInput.press('Enter');
    await tagInput.fill('   ');
    await tagInput.press('Enter');

    // "alpha" is not added a second time and the spaces-only input is not added as a tag.
    await expect(tagPills).toHaveCount(1);
    await expect(tagPills.filter({ hasText: 'alpha' })).toHaveCount(1);
    await expect(tagInput).toHaveValue('');

    // 3. Click the × next to the "alpha" tag.
    await tagPills.filter({ hasText: 'alpha' }).locator('i.ion-close-round').click();

    // The "alpha" tag is removed from the list.
    await expect(tagPills).toHaveCount(0);

    // 4. Type "beta" in the tag field without pressing Enter, fill title/description/body, and click "Publish Article".
    const title = `Tag input edge case ${Date.now()}`;
    await tagInput.fill('beta');
    await fillEditorFields(page, title, 'Edge case description', 'Edge case body');
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The published article includes "beta" as a tag (leftover text in the tag field is added, FR-048).
    await expect(page).toHaveURL(/\/article\//);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expect(page.locator('.article-content ul.tag-list li', { hasText: 'beta' })).toHaveCount(1);

    // Clean up the created article.
    await deleteCurrentArticle(page);
  });

  test('Edit article: prefilled editor, save and new slug every save', async ({ page }) => {
    // 1. Sign in as alice and create an article titled "Original title" with description "Desc" and body "Body" and tag "editing".
    await signIn(page);
    await page.goto('/editor');
    await fillEditorFields(page, 'Original title', 'Desc', 'Body');
    await addTag(page, 'editing');
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The article opens at /article/Original-title-<8chars>.
    await expect(page).toHaveURL(/\/article\/Original-title-[0-9a-f]{8}$/);
    const originalUrl = page.url();

    // 2. Record the article URL, then click "Edit Article".
    await page.getByRole('link', { name: /Edit Article/ }).first().click();

    // The editor opens at /editor/<slug> with Title "Original title", Description "Desc", Body "Body" and tag "editing" filled in (tag order not specified).
    await expect(page).toHaveURL(/\/editor\/Original-title-[0-9a-f]{8}$/);
    await expect(page.getByPlaceholder('Article Title')).toHaveValue('Original title');
    await expect(page.getByPlaceholder("What's this article about?")).toHaveValue('Desc');
    await expect(page.getByPlaceholder('Write your article (in markdown)')).toHaveValue('Body');
    await expect(page.locator('.editor-page .tag-list .tag-pill', { hasText: 'editing' })).toHaveCount(1);

    // 3. Change the title to "Updated title", click "Publish Article".
    await page.getByPlaceholder('Article Title').fill('Updated title');
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The article page opens showing "Updated title".
    await expect(page.getByRole('heading', { name: 'Updated title', level: 1 })).toBeVisible();

    // The address changed and matches /article/Updated-title-<8chars>.
    await expect(page).toHaveURL(/\/article\/Updated-title-[0-9a-f]{8}$/);
    const updatedUrl = page.url();
    expect(updatedUrl).not.toBe(originalUrl);

    // 4. Click "Edit Article" and click "Publish Article" again without changing any field.
    await page.getByRole('link', { name: /Edit Article/ }).first().click();
    await expect(page).toHaveURL(/\/editor\/Updated-title-[0-9a-f]{8}$/);
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The article page opens again at a new address with the same title part and 8 new random characters (FR-052).
    await expect(page).toHaveURL(/\/article\/Updated-title-[0-9a-f]{8}$/);
    const finalUrl = page.url();
    expect(finalUrl).not.toBe(updatedUrl);
    expect(new URL(finalUrl).pathname).not.toBe(new URL(updatedUrl).pathname);

    // 5. Open the home page and alice's profile.
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();

    // The article appears with its updated title in the Global Feed and in alice's My Posts tab, and not with the old title.
    await expect(page.getByRole('heading', { name: 'Updated title', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Original title', exact: true })).toHaveCount(0);
    await page.goto('/profile/alice');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Updated title', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Original title', exact: true })).toHaveCount(0);

    // Clean up the created article.
    await page.goto(finalUrl);
    await expect(page.getByRole('heading', { name: 'Updated title', level: 1 })).toBeVisible();
    await deleteCurrentArticle(page);
  });

  test('Edit article validation: emptying fields', async ({ page }) => {
    // 1. Sign in as alice, open one of her articles and click "Edit Article".
    await signIn(page);
    await openArticleByTitle(page, 'Flaky tests: a field guide');
    const slug = new URL(page.url()).pathname.split('/article/')[1];
    await page.getByRole('link', { name: /Edit Article/ }).first().click();

    // The editor is prefilled with the article's fields.
    await expect(page).toHaveURL(new RegExp(`/editor/${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    await expect(page.getByPlaceholder('Article Title')).toHaveValue('Flaky tests: a field guide');
    await expect(page.getByPlaceholder("What's this article about?")).toHaveValue(
      'How to find, fix and prevent tests that fail at random',
    );
    await expect(page.getByPlaceholder('Write your article (in markdown)')).toHaveValue(/Most flaky tests/);

    // 2. Empty the title, description and body and click "Publish Article".
    await page.getByPlaceholder('Article Title').fill('');
    await page.getByPlaceholder("What's this article about?").fill('');
    await page.getByPlaceholder('Write your article (in markdown)').fill('');
    await page.getByRole('button', { name: 'Publish Article' }).click();

    // The editor shows "title String must contain at least 1 character(s)", "description String must contain at least 1 character(s)" and "body String must contain at least 1 character(s)".
    const errors = page.locator('.error-messages');
    await expect(errors).toContainText('title String must contain at least 1 character(s)');
    await expect(errors).toContainText('description String must contain at least 1 character(s)');
    await expect(errors).toContainText('body String must contain at least 1 character(s)');

    // The address stays on the editor route and nothing is saved.
    await expect(page).toHaveURL(/\/editor\//);

    // 3. Re-open the article from the Global Feed.
    await openArticleByTitle(page, 'Flaky tests: a field guide');

    // The article still has its old title and content (FR-053).
    await expect(page.getByRole('heading', { name: 'Flaky tests: a field guide', level: 1 })).toBeVisible();
    await expect(page.locator('.article-content')).toContainText('Most flaky tests share a handful of causes');
  });

  test('Opening the editor for another user\'s article redirects home', async ({ page }) => {
    // 1. Sign in as bob and open an article written by alice (e.g. "Release notes for testers") to get its /article/<slug> address.
    await signIn(page, 'bob@example.com');
    await openArticleByTitle(page, 'Release notes for testers');
    const slug = new URL(page.url()).pathname.split('/article/')[1];

    // Bob sees "Follow alice" and a favourite button, not "Edit Article".
    const followButtons = page.locator('app-follow-button button');
    await expect(followButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(followButtons.nth(i)).toContainText(/(Follow|Unfollow) alice/);
    }
    const favoriteButtons = page.locator('app-favorite-button button');
    await expect(favoriteButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(favoriteButtons.nth(i)).toContainText(/(Favorite|Unfavorite) Article \(\d+\)/);
    }
    await expect(page.getByRole('link', { name: /Edit Article/ })).toHaveCount(0);

    // 2. Replace /article/ with /editor/ in the address and navigate to it.
    await page.goto(`/editor/${slug}`);

    // The app redirects to the home page / (FR-054).
    await expect(page).toHaveURL(url => url.pathname === '/' && url.search === '');
  });

  test('Delete article immediately and remove from lists', async ({ page }) => {
    // 1. Sign in as alice and open an article she authored.
    await signIn(page);
    const title = `Delete me test ${Date.now()}`;
    await page.goto('/editor');
    await fillEditorFields(page, title, 'Article to delete', 'This article will be deleted.');
    await page.getByRole('button', { name: 'Publish Article' }).click();
    await expect(page).toHaveURL(/\/article\//);
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();

    // "Edit Article" and "Delete Article" are shown under the title and below the body.
    await expect(page.getByRole('link', { name: /Edit Article/ })).toHaveCount(2);
    const deleteButtons = page.getByRole('button', { name: /Delete Article/ });
    await expect(deleteButtons).toHaveCount(2);

    // 2. Click "Delete Article" and watch for any confirmation dialog.
    let dialogAppeared = false;
    page.on('dialog', async dialog => {
      dialogAppeared = true;
      await dialog.dismiss();
    });
    await deleteButtons.first().click();

    // The app opens the home page /.
    await expect(page).toHaveURL(/\/$/);

    // No confirmation dialog appears.
    expect(dialogAppeared).toBe(false);

    // 3. Check the Global Feed and alice's profile My Posts tab.
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(0);

    await page.goto('/profile/alice');
    await expect(page.locator('app-article-preview').first()).toBeVisible();

    // The deleted article is no longer listed in the Global Feed or alice's My Posts tab (FR-055).
    await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(0);
  });

  test('Author controls appear twice and are replaced for other users/signed-out visitors', async ({ page }) => {
    // 1. Sign in as alice and open her article "Release notes for testers".
    await signIn(page);
    await openArticleByTitle(page, 'Release notes for testers');

    // "Edit Article" and "Delete Article" appear twice: under the title and below the body.
    await expect(page.getByRole('link', { name: /Edit Article/ })).toHaveCount(2);
    await expect(page.getByRole('button', { name: /Delete Article/ })).toHaveCount(2);

    // "Follow alice" and "Favorite Article" are not shown.
    await expect(page.locator('app-follow-button')).toHaveCount(0);
    await expect(page.locator('app-favorite-button')).toHaveCount(0);

    // 2. Sign in as bob and open alice's same article.
    await signOut(page);
    await signIn(page, 'bob@example.com');
    await openArticleByTitle(page, 'Release notes for testers');

    // Bob sees "Follow alice" (or "Unfollow alice") and "Favorite Article (<count>)" in both places.
    const followButtons = page.locator('app-follow-button button');
    await expect(followButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(followButtons.nth(i)).toContainText(/(Follow|Unfollow) alice/);
    }
    const favoriteButtons = page.locator('app-favorite-button button');
    await expect(favoriteButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(favoriteButtons.nth(i)).toContainText(/(Favorite|Unfavorite) Article \(\d+\)/);
    }

    // "Edit Article" and "Delete Article" are not shown (FR-045).
    await expect(page.getByRole('link', { name: /Edit Article/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Delete Article/ })).toHaveCount(0);
  });
});
