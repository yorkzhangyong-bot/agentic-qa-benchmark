// spec: results/plan.md
// seed: tests/e2e/seed.spec.ts

import { test, expect, Page } from '@playwright/test';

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

async function commentCardByAuthor(page: Page, username: string) {
  const cards = page.locator('app-article-comment');
  const count = await cards.count();
  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    const author = (await card.locator('a.comment-author').nth(1).textContent())?.trim();
    if (author === username) return card;
  }
  throw new Error(`Comment by "${username}" was not found`);
}

async function expectDatesNewestFirst(page: Page) {
  const times = (await page.locator('app-article-preview .date').allTextContents()).map(d => Date.parse(d.trim()));
  expect(times.length).toBeGreaterThan(0);
  for (let i = 0; i < times.length - 1; i++) {
    expect(times[i]).toBeGreaterThanOrEqual(times[i + 1]);
  }
}

test.describe('Profiles', () => {
  test('Alice\'s profile: details, tabs, counts and pagination', async ({ page }) => {
    // 1. Signed out, open /profile/alice.
    await page.goto('/profile/alice');

    // The page shows "alice" and the bio "QA lead. Writes about test strategy and automation.".
    await expect(page.locator('.profile-page .user-info h4')).toHaveText('alice');
    await expect(page.locator('.profile-page .user-info p')).toHaveText(
      'QA lead. Writes about test strategy and automation.',
    );

    // Tabs "My Posts" (selected) and "Favorited Posts" are shown.
    const tabs = page.locator('.articles-toggle .nav-link');
    await expect(tabs).toHaveText(['My Posts', 'Favorited Posts']);
    await expect(tabs.nth(0)).toHaveClass(/active/);

    // 10 articles are listed, newest first, with page buttons "1" and "2".
    await expect(page.locator('app-article-preview')).toHaveCount(10);
    await expectDatesNewestFirst(page);
    await expect(page.locator('.pagination .page-link')).toHaveText(['1', '2']);
    await expect(page.locator('.pagination .page-item.active .page-link')).toHaveText('1');

    // 2. Click page button "2".
    await page.locator('.pagination').getByRole('button', { name: '2' }).click();

    // Page 2 of alice's My Posts lists "Writing your first end-to-end test" and "Why we test" (FR-041).
    await expect(page.locator('app-article-preview')).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Writing your first end-to-end test', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Why we test', exact: true })).toBeVisible();

    // 3. Click the "Favorited Posts" tab.
    await tabs.nth(1).click();

    // The address becomes /profile/alice/favorites and "Favorited Posts" is selected.
    await expect(page).toHaveURL(/\/profile\/alice\/favorites$/);
    await expect(page.locator('.articles-toggle .nav-link').nth(1)).toHaveClass(/active/);

    // 6 favourited articles are listed, newest first.
    await expect(page.locator('app-article-preview')).toHaveCount(6);
    await expectDatesNewestFirst(page);
  });

  test('Seed profile counts and empty states', async ({ page }) => {
    // 1. Open /profile/bob signed out.
    await page.goto('/profile/bob');

    // 6 posts are listed and no page buttons are shown (one page).
    await expect(page.locator('app-article-preview')).toHaveCount(6);
    await expect(page.locator('.pagination .page-item')).toHaveCount(0);

    // 2. Open /profile/carol signed out.
    await page.goto('/profile/carol');

    // 4 posts are listed.
    await expect(page.locator('app-article-preview')).toHaveCount(4);

    // 3. Open /profile/dave signed out.
    await page.goto('/profile/dave');

    // 2 posts are listed.
    await expect(page.locator('app-article-preview')).toHaveCount(2);

    // No bio is shown and the default avatar /assets/default-avatar.svg is shown.
    await expect(page.locator('.profile-page .user-info p')).toHaveText('');
    await expect(page.locator('.profile-page .user-info img.user-img')).toHaveAttribute(
      'src',
      '/assets/default-avatar.svg',
    );

    // 4. Open /profile/erin signed out, My Posts tab.
    await page.goto('/profile/erin');

    // The page shows "No articles are here... yet." and no page buttons.
    await expect(page.locator('.empty-feed-message')).toHaveText('No articles are here... yet.');
    await expect(page.locator('.pagination .page-item')).toHaveCount(0);

    // 5. On erin's profile click "Favorited Posts".
    await page.locator('.articles-toggle').getByRole('link', { name: 'Favorited Posts' }).click();

    // The address is /profile/erin/favorites and 11 favourited articles are listed with page buttons "1" and "2" (FR-070).
    await expect(page).toHaveURL(/\/profile\/erin\/favorites$/);
    await expect(page.locator('.pagination .page-link')).toHaveText(['1', '2']);
    await expect(page.locator('app-article-preview')).toHaveCount(10);
    await page.locator('.pagination').getByRole('button', { name: '2' }).click();
    await expect(page.locator('app-article-preview')).toHaveCount(1);
  });

  test('Default avatar for users without pictures across the app', async ({ page }) => {
    // 1. Open an article comment list containing carol, dave and erin (e.g. "Exploratory testing sessions that actually find bugs").
    await openArticleByTitle(page, 'Exploratory testing sessions that actually find bugs');

    // Carol, dave and erin each show the default avatar image /assets/default-avatar.svg.
    for (const username of ['carol', 'dave', 'erin']) {
      await expect(commentCardByAuthor(page, username).locator('img.comment-author-img')).toHaveAttribute(
        'src',
        '/assets/default-avatar.svg',
      );
    }

    // 2. Open /profile/dave.
    await page.goto('/profile/dave');

    // Dave's profile shows /assets/default-avatar.svg.
    await expect(page.locator('.profile-page .user-info img.user-img')).toHaveAttribute(
      'src',
      '/assets/default-avatar.svg',
    );

    // 3. Open a Global Feed preview by carol, dave or erin.
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const carolPreview = page
      .locator('app-article-preview')
      .filter({ has: page.locator('a.author', { hasText: 'carol' }) })
      .first();

    // The preview shows /assets/default-avatar.svg for that author.
    await expect(carolPreview.locator('app-article-meta img')).toHaveAttribute('src', '/assets/default-avatar.svg');
  });
});
