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

async function findPreviewByTitle(page: Page, title: string) {
  for (let p = 1; p <= 3; p++) {
    await page.goto(p === 1 ? '/' : `/?page=${p}`);
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const preview = page
      .locator('app-article-preview')
      .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
    if ((await preview.count()) > 0) {
      return preview.first();
    }
  }
  throw new Error(`Article "${title}" was not found in the Global Feed`);
}

test.describe('Favourites', () => {
  test('Favourite and unfavourite an article on its page', async ({ page }) => {
    // 1. Sign in as alice and open the article "Keyboard navigation checklist" (0 favourites).
    await signIn(page);
    await openArticleByTitle(page, 'Keyboard navigation checklist');

    // The page shows "Favorite Article (0)" in both places (under title and below body).
    const favoriteButtons = page.locator('app-favorite-button button');
    await expect(favoriteButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(favoriteButtons.nth(i)).toContainText('Favorite Article (0)');
    }

    // 2. Click "Favorite Article (0)" under the title.
    await favoriteButtons.first().click();

    // Both buttons change to "Unfavorite Article (1)" (FR-062).
    await expect(favoriteButtons.nth(0)).toContainText('Unfavorite Article (1)');
    await expect(favoriteButtons.nth(1)).toContainText('Unfavorite Article (1)');

    // 3. Reload the page.
    await page.reload();

    // The article still shows "Unfavorite Article (1)" in both places.
    const reloadedButtons = page.locator('app-favorite-button button');
    await expect(reloadedButtons).toHaveCount(2);
    await expect(reloadedButtons.nth(0)).toContainText('Unfavorite Article (1)');
    await expect(reloadedButtons.nth(1)).toContainText('Unfavorite Article (1)');

    // 4. Click "Unfavorite Article (1)".
    await reloadedButtons.first().click();

    // Both buttons change back to "Favorite Article (0)".
    await expect(reloadedButtons.nth(0)).toContainText('Favorite Article (0)');
    await expect(reloadedButtons.nth(1)).toContainText('Favorite Article (0)');
  });

  test('Heart button in Global Feed toggles favourite and counts agree', async ({ page }) => {
    // 1. Sign in as alice and locate "Keyboard navigation checklist" in the Global Feed (navigate to its page if needed).
    await signIn(page);
    const preview = await findPreviewByTitle(page, 'Keyboard navigation checklist');
    const heart = preview.locator('app-favorite-button button');

    // The heart button is outlined and shows 0.
    await expect(heart).toHaveClass(/btn-outline-primary/);
    await expect(heart).toContainText('0');

    // 2. Click the heart button on that preview.
    await heart.click();

    // The heart becomes filled and the count changes from 0 to 1.
    await expect(heart).toHaveClass(/\bbtn-primary\b/);
    await expect(heart).toContainText('1');

    // 3. Open the article page for that article.
    await preview.getByRole('heading', { name: 'Keyboard navigation checklist', exact: true }).click();
    await expect(page).toHaveURL(/\/article\//);

    // The page shows "Unfavorite Article (1)" in both places (SC-005).
    const articleButtons = page.locator('app-favorite-button button');
    await expect(articleButtons).toHaveCount(2);
    await expect(articleButtons.nth(0)).toContainText('Unfavorite Article (1)');
    await expect(articleButtons.nth(1)).toContainText('Unfavorite Article (1)');

    // 4. Return to the Global Feed and click the filled heart to unfavourite.
    const previewAgain = await findPreviewByTitle(page, 'Keyboard navigation checklist');
    const heartAgain = previewAgain.locator('app-favorite-button button');
    await expect(heartAgain).toContainText('1');
    await heartAgain.click();

    // The heart returns to outlined and the count returns to 0.
    await expect(heartAgain).toHaveClass(/btn-outline-primary/);
    await expect(heartAgain).toContainText('0');

    // 5. Open the article page.
    await previewAgain.getByRole('heading', { name: 'Keyboard navigation checklist', exact: true }).click();
    await expect(page).toHaveURL(/\/article\//);

    // The page shows "Favorite Article (0)" again (SC-005).
    const articleButtonsAgain = page.locator('app-favorite-button button');
    await expect(articleButtonsAgain).toHaveCount(2);
    await expect(articleButtonsAgain.nth(0)).toContainText('Favorite Article (0)');
    await expect(articleButtonsAgain.nth(1)).toContainText('Favorite Article (0)');
  });

  test('Favorited Posts tab lists favourites and unfavourite lingers until reload', async ({ page }) => {
    // 1. Sign in as alice, open "Keyboard navigation checklist" and click "Favorite Article (0)" so it becomes "Unfavorite Article (1)".
    await signIn(page);
    await openArticleByTitle(page, 'Keyboard navigation checklist');
    const articleButtons = page.locator('app-favorite-button button');
    await expect(articleButtons.first()).toContainText('Favorite Article (0)');
    await articleButtons.first().click();
    await expect(articleButtons.nth(0)).toContainText('Unfavorite Article (1)');
    await expect(articleButtons.nth(1)).toContainText('Unfavorite Article (1)');

    // 2. Open /profile/alice/favorites (via alice's profile, "Favorited Posts" tab).
    await page.goto('/profile/alice');
    await page.locator('.articles-toggle').getByRole('link', { name: 'Favorited Posts' }).click();

    // The address is /profile/alice/favorites and "Favorited Posts" is selected.
    await expect(page).toHaveURL(/\/profile\/alice\/favorites$/);
    await expect(page.locator('.articles-toggle').getByRole('link', { name: 'Favorited Posts' })).toHaveClass(/active/);

    // "Keyboard navigation checklist" is listed.
    const favoritePreview = page
      .locator('app-article-preview')
      .filter({ has: page.getByRole('heading', { name: 'Keyboard navigation checklist', exact: true }) });
    await expect(favoritePreview).toHaveCount(1);
    await expect(favoritePreview).toBeVisible();

    // 3. Unfavourite "Keyboard navigation checklist" from within the Favorited Posts tab (click its heart button).
    const heart = favoritePreview.locator('app-favorite-button button');
    await expect(heart).toHaveClass(/\bbtn-primary\b/);
    await heart.click();

    // The article remains listed in the tab with an outlined heart until the page is reloaded (Edge Cases, FR-063).
    await expect(favoritePreview).toBeVisible();
    await expect(heart).toHaveClass(/btn-outline-primary/);
    await expect(heart).toContainText('0');

    // 4. Reload the page.
    await page.reload();

    // The article is gone from Favorited Posts and alice's favourites are back to the seeded 6.
    await expect(page.locator('app-article-preview')).toHaveCount(6);
    await expect(
      page
        .locator('app-article-preview')
        .filter({ has: page.getByRole('heading', { name: 'Keyboard navigation checklist', exact: true }) }),
    ).toHaveCount(0);
  });

  test('Signed-out visitor clicking a heart or Favorite Article goes to /register', async ({ page }) => {
    // 1. Signed out on the Global Feed, click a heart button in an article preview.
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    await page.locator('app-article-preview app-favorite-button button').first().click();

    // The app navigates to /register (FR-064).
    await expect(page).toHaveURL(/\/register$/);

    // 2. Signed out, open an article page and click "Favorite Article (4)" (e.g. "Flaky tests: a field guide").
    await openArticleByTitle(page, 'Flaky tests: a field guide');
    const favoriteButtons = page.locator('app-favorite-button button');
    await expect(favoriteButtons).toHaveCount(2);
    await expect(favoriteButtons.first()).toContainText('Favorite Article (4)');
    await favoriteButtons.first().click();

    // The app navigates to /register.
    await expect(page).toHaveURL(/\/register$/);
  });
});
