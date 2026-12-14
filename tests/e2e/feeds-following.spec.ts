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

async function expectDatesNewestFirst(page: Page) {
  const times = (await page.locator('app-article-preview .date').allTextContents()).map(d => Date.parse(d.trim()));
  expect(times.length).toBeGreaterThan(0);
  for (let i = 0; i < times.length - 1; i++) {
    expect(times[i]).toBeGreaterThanOrEqual(times[i + 1]);
  }
}

test.describe('Personal Feed, Following and Seed Accounts', () => {
  test('Feed tabs for signed-in users and alice\'s Your Feed', async ({ page }) => {
    // 1. Sign in as alice@example.com / Password123! and check the feed tabs on /.
    await signIn(page, 'alice@example.com');

    // "Global Feed" is selected by default and the tabs are "Your Feed" then "Global Feed".
    const tabs = page.locator('.feed-toggle li:not([hidden]) .nav-link');
    await expect(tabs).toHaveText(['Your Feed', 'Global Feed']);
    await expect(tabs.nth(1)).toHaveClass(/active/);

    // 2. Click "Your Feed" (or open /?feed=following).
    await tabs.nth(0).click();

    // The address becomes /?feed=following.
    await expect(page).toHaveURL(/\/\?feed=following$/);

    // The list shows 10 articles by bob and carol on one page, newest first, starting with "Rate limiting in Node without Redis" and ending with "SQLite is enough for most side projects" (FR-031).
    const previews = page.locator('app-article-preview');
    await expect(previews).toHaveCount(10);
    await expect(previews.first().locator('h1')).toHaveText('Rate limiting in Node without Redis');
    await expect(previews.last().locator('h1')).toHaveText('SQLite is enough for most side projects');
    const authors = (await page.locator('app-article-preview a.author').allTextContents()).map(a => a.trim());
    expect(authors).toHaveLength(10);
    for (const author of authors) {
      expect(['bob', 'carol']).toContain(author);
    }
    await expectDatesNewestFirst(page);
    await expect(page.locator('.pagination .page-link')).toHaveText(['1']);
  });

  test('Seed accounts\' Your Feed counts and sign-in', async ({ page }) => {
    const checkFeed = async (email: string, username: string, expectedTotal: number, pages: string[]) => {
      await signIn(page, email);
      await page.goto('/?feed=following');

      // The header shows the signed-in username.
      await expect(page.locator('nav.navbar ul.navbar-nav')).toContainText(username);

      // The expected page buttons are shown.
      await expect(page.locator('.pagination .page-link')).toHaveText(pages);

      let total = 0;
      for (let p = 1; p <= pages.length; p++) {
        await page.goto(p === 1 ? '/?feed=following' : `/?feed=following&page=${p}`);
        await expect(page.locator('app-article-preview').first()).toBeVisible();
        total += await page.locator('app-article-preview').count();
      }
      expect(total).toBe(expectedTotal);
    };

    // 1. Sign in as bob@example.com / Password123! and open /?feed=following.
    // The header shows "bob". Your Feed shows 12 articles with page buttons "1" and "2".
    await checkFeed('bob@example.com', 'bob', 12, ['1', '2']);

    // 2. Sign out and sign in as carol@example.com / Password123!, then open /?feed=following.
    // The header shows "carol". Your Feed shows 18 articles with page buttons "1" and "2".
    await signOut(page);
    await checkFeed('carol@example.com', 'carol', 18, ['1', '2']);

    // 3. Sign out and sign in as dave@example.com / Password123!, then open /?feed=following.
    // The header shows "dave". Your Feed shows 22 articles with page buttons "1", "2" and "3".
    await signOut(page);
    await checkFeed('dave@example.com', 'dave', 22, ['1', '2', '3']);

    // 4. Sign out and sign in as erin@example.com / Password123!, then open /?feed=following.
    await signOut(page);
    await signIn(page, 'erin@example.com');
    await page.goto('/?feed=following');

    // The header shows "erin".
    await expect(page.locator('nav.navbar ul.navbar-nav')).toContainText('erin');

    // Your Feed is empty with no page buttons and shows the empty feed message where "Global Feed" links to / (FR-033, SC-002).
    const empty = page.locator('.empty-feed-message');
    await expect(empty).toContainText('Your feed is empty. Follow some users to see their articles here, or check out the');
    await expect(empty.getByRole('link', { name: 'Global Feed' })).toHaveAttribute('href', '/');
    await expect(page.locator('.pagination .page-item')).toHaveCount(0);
  });

  test('Follow and unfollow bob from bob\'s profile updates Your Feed', async ({ page }) => {
    // 1. Sign in as erin@example.com / Password123! and confirm /?feed=following is empty.
    await signIn(page, 'erin@example.com');
    await page.goto('/?feed=following');

    // The empty feed message is shown.
    await expect(page.locator('.empty-feed-message')).toContainText('Your feed is empty. Follow some users');

    // 2. Open /profile/bob.
    await page.goto('/profile/bob');

    // The profile shows "bob" and an outlined "Follow bob" button.
    await expect(page.locator('.profile-page .user-info h4')).toHaveText('bob');
    const followButton = page.locator('.profile-page .user-info app-follow-button button');
    await expect(followButton).toHaveCount(1);
    await expect(followButton).toContainText('Follow bob');
    await expect(followButton).toHaveClass(/btn-outline-secondary/);

    // 3. Click "Follow bob".
    await followButton.click();

    // The button changes to "Unfollow bob".
    await expect(followButton).toContainText('Unfollow bob');

    // 4. Open /?feed=following.
    await page.goto('/?feed=following');

    // Your Feed lists bob's 6 articles on one page, newest first (FR-066).
    const previews = page.locator('app-article-preview');
    await expect(previews).toHaveCount(6);
    await expect(previews.first().locator('h1')).toHaveText('Rate limiting in Node without Redis');
    const authors = (await page.locator('app-article-preview a.author').allTextContents()).map(a => a.trim());
    for (const author of authors) {
      expect(author).toBe('bob');
    }
    await expectDatesNewestFirst(page);
    await expect(page.locator('.pagination .page-link')).toHaveText(['1']);

    // 5. Reload the page.
    await page.reload();

    // The 6 articles and the follow state persist.
    await expect(page.locator('app-article-preview')).toHaveCount(6);
    await page.goto('/profile/bob');
    await expect(page.locator('.profile-page .user-info app-follow-button button')).toContainText('Unfollow bob');

    // 6. Open /profile/bob and click "Unfollow bob".
    const unfollowButton = page.locator('.profile-page .user-info app-follow-button button');
    await unfollowButton.click();

    // The button changes back to "Follow bob".
    await expect(unfollowButton).toContainText('Follow bob');

    // 7. Open /?feed=following.
    await page.goto('/?feed=following');

    // Your Feed is empty again showing the empty feed message (SC-006).
    await expect(page.locator('.empty-feed-message')).toContainText('Your feed is empty. Follow some users');
  });

  test('Following from an article page and persistence after re-sign-in', async ({ page }) => {
    // 1. Sign in as erin, open bob's article "Rate limiting in Node without Redis".
    await signIn(page, 'erin@example.com');
    await openArticleByTitle(page, 'Rate limiting in Node without Redis');

    // The page shows "Follow bob" and a favourite button in both places.
    const followButtons = page.locator('app-follow-button button');
    await expect(followButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(followButtons.nth(i)).toContainText('Follow bob');
    }
    const favoriteButtons = page.locator('app-favorite-button button');
    await expect(favoriteButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(favoriteButtons.nth(i)).toContainText(/(Favorite|Unfavorite) Article \(\d+\)/);
    }

    // 2. Click "Follow bob" under the title.
    await followButtons.first().click();

    // Both Follow buttons change to "Unfollow bob".
    await expect(followButtons.nth(0)).toContainText('Unfollow bob');
    await expect(followButtons.nth(1)).toContainText('Unfollow bob');

    // 3. Sign out, sign in again as erin and open /?feed=following.
    await signOut(page);
    await signIn(page, 'erin@example.com');
    await page.goto('/?feed=following');

    // Your Feed still lists bob's 6 articles (SC-008).
    await expect(page.locator('app-article-preview')).toHaveCount(6);

    // 4. Unfollow bob to restore the seed state.
    await page.goto('/profile/bob');
    const unfollowButton = page.locator('.profile-page .user-info app-follow-button button');
    await expect(unfollowButton).toContainText('Unfollow bob');
    await unfollowButton.click();
    await expect(unfollowButton).toContainText('Follow bob');
    await page.goto('/?feed=following');

    // Your Feed is empty again.
    await expect(page.locator('.empty-feed-message')).toContainText('Your feed is empty. Follow some users');
  });

  test('Signed-out visitor clicking Follow is sent to /login', async ({ page }) => {
    // 1. Signed out, open /profile/bob and click "Follow bob".
    await page.goto('/profile/bob');
    await page.locator('.profile-page .user-info app-follow-button button').click();

    // The app navigates to /login (FR-067).
    await expect(page).toHaveURL(/\/login$/);

    // 2. Signed out, open an article page and click "Follow alice".
    await openArticleByTitle(page, 'Flaky tests: a field guide');
    await page.locator('app-follow-button button').first().click();

    // The app navigates to /login.
    await expect(page).toHaveURL(/\/login$/);
  });

  test('Your Feed pagination keeps feed and page in the address', async ({ page }) => {
    // 1. Sign in as bob and open /?feed=following.
    await signIn(page, 'bob@example.com');
    await page.goto('/?feed=following');

    // Page buttons "1" and "2" are shown with "1" highlighted.
    await expect(page.locator('.pagination .page-link')).toHaveText(['1', '2']);
    await expect(page.locator('.pagination .page-item.active .page-link')).toHaveText('1');
    const page1Titles = (await page.locator('app-article-preview h1').allTextContents()).map(t => t.trim());
    const page1Times = (await page.locator('app-article-preview .date').allTextContents()).map(d => Date.parse(d.trim()));
    const page1LastTime = page1Times[page1Times.length - 1];

    // 2. Click page button "2".
    await page.locator('.pagination').getByRole('button', { name: '2' }).click();

    // The address becomes /?feed=following&page=2.
    await expect(page).toHaveURL(/\/\?feed=following&page=2$/);

    // The list shows the 2 oldest articles in bob's feed and page button "2" is highlighted (FR-040).
    const page2Titles = (await page.locator('app-article-preview h1').allTextContents()).map(t => t.trim());
    expect(page2Titles).toHaveLength(2);
    for (const title of page2Titles) {
      expect(page1Titles).not.toContain(title);
    }
    const page2Times = (await page.locator('app-article-preview .date').allTextContents()).map(d => Date.parse(d.trim()));
    for (const time of page2Times) {
      expect(time).toBeLessThanOrEqual(page1LastTime);
    }
    await expect(page.locator('.pagination .page-item.active .page-link')).toHaveText('2');

    // 3. Open /?feed=following&page=2 directly.
    await page.goto('/?feed=following&page=2');

    // The same 2 articles are shown.
    await expect(page.locator('app-article-preview h1')).toHaveText(page2Titles);
  });

  test('Own profile shows Edit Profile Settings instead of Follow', async ({ page }) => {
    // 1. Sign in as alice and open /profile/alice.
    await signIn(page, 'alice@example.com');
    await page.goto('/profile/alice');

    // An "Edit Profile Settings" link pointing to /settings is shown.
    await expect(page.getByRole('link', { name: /Edit Profile Settings/ })).toHaveAttribute('href', '/settings');

    // No "Follow alice" or "Unfollow alice" button is shown (FR-068).
    await expect(page.locator('app-follow-button')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /(Follow|Unfollow) alice/i })).toHaveCount(0);
  });
});
