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

function visibleFeedTabs(page: Page) {
  return page.locator('.feed-toggle li:not([hidden]) .nav-link');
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

test.describe('Anonymous Browsing and Discovery', () => {
  test('Global Feed first page, header and banner for signed-out visitor', async ({ page }) => {
    // 1. Open http://localhost:4200/ signed out.
    await page.goto('/');

    // The header shows the Conduit logo followed by the links "Home" (/), "Sign in" (/login) and "Sign up" (/register) in that order.
    const header = page.locator('nav.navbar');
    await expect(header.locator('a.navbar-brand img[alt="Conduit"]')).toBeVisible();
    const navLinks = header.locator('ul.navbar-nav a.nav-link');
    await expect(navLinks).toHaveCount(3);
    await expect(navLinks.nth(0)).toHaveText('Home');
    await expect(navLinks.nth(0)).toHaveAttribute('href', '/');
    await expect(navLinks.nth(1)).toHaveText('Sign in');
    await expect(navLinks.nth(1)).toHaveAttribute('href', '/login');
    await expect(navLinks.nth(2)).toHaveText('Sign up');
    await expect(navLinks.nth(2)).toHaveAttribute('href', '/register');

    // A banner with the Conduit logo is shown above the article list.
    await expect(page.locator('.home-page .banner img[alt="Conduit"]')).toBeVisible();

    // The only feed tab shown is "Global Feed", and it is selected.
    const tabs = visibleFeedTabs(page);
    await expect(tabs).toHaveCount(1);
    await expect(tabs.first()).toHaveText('Global Feed');
    await expect(tabs.first()).toHaveClass(/active/);

    // The article list shows exactly 10 article previews; the first is "Release notes for testers" by alice dated January 28, 2026 and the last is "Migrating a Node service to ESM" by bob.
    const previews = page.locator('app-article-preview');
    await expect(previews).toHaveCount(10);
    await expect(previews.first().locator('h1')).toHaveText('Release notes for testers');
    await expect(previews.first().locator('a.author')).toHaveText('alice');
    await expect(previews.first().locator('.date')).toHaveText('January 28, 2026');
    await expect(previews.last().locator('h1')).toHaveText('Migrating a Node service to ESM');
    await expect(previews.last().locator('a.author')).toHaveText('bob');

    // Article previews are ordered newest first by the date shown.
    const times = (await page.locator('app-article-preview .date').allTextContents()).map(d => Date.parse(d.trim()));
    expect(times).toHaveLength(10);
    for (let i = 0; i < times.length - 1; i++) {
      expect(times[i]).toBeGreaterThanOrEqual(times[i + 1]);
    }

    // Page buttons "1", "2" and "3" appear below the list, with "1" highlighted.
    await expect(page.locator('.pagination .page-link')).toHaveText(['1', '2', '3']);
    await expect(page.locator('.pagination .page-item.active .page-link')).toHaveText('1');

    // 2. Click the "Home" link in the header.
    await header.getByRole('link', { name: 'Home' }).click();
    await expect(page).toHaveURL(/\/$/);

    // The address is / and the Global Feed is shown.
    await expect(visibleFeedTabs(page).first()).toHaveText('Global Feed');
    await expect(visibleFeedTabs(page).first()).toHaveClass(/active/);
  });

  test('Global Feed pagination: page 3 and direct page URL', async ({ page }) => {
    // 1. Open http://localhost:4200/ signed out and wait for the Global Feed to load.
    await page.goto('/');
    await expect(page.locator('app-article-preview')).toHaveCount(10);

    // Page buttons "1", "2" and "3" are shown, with "1" highlighted.
    await expect(page.locator('.pagination .page-link')).toHaveText(['1', '2', '3']);
    await expect(page.locator('.pagination .page-item.active .page-link')).toHaveText('1');

    // 2. Click page button "3".
    await page.locator('.pagination').getByRole('button', { name: '3' }).click();

    // The address becomes /?page=3.
    await expect(page).toHaveURL(/\/\?page=3$/);

    // The list shows 4 articles in newest-first order: "Accessible forms in Angular", "Writing your first end-to-end test", "SQLite is enough for most side projects", "Why we test" (ending with "Why we test").
    await expect(page.locator('app-article-preview h1')).toHaveText([
      'Accessible forms in Angular',
      'Writing your first end-to-end test',
      'SQLite is enough for most side projects',
      'Why we test',
    ]);

    // Page button "3" is highlighted.
    await expect(page.locator('.pagination .page-item.active .page-link')).toHaveText('3');

    // 3. Open http://localhost:4200/?page=2 directly.
    await page.goto('/?page=2');
    await expect(page.locator('app-article-preview')).toHaveCount(10);

    // The list starts with "Markdown cheat sheet for Conduit authors", contains 10 articles and page button "2" is highlighted.
    await expect(page.locator('app-article-preview h1').first()).toHaveText('Markdown cheat sheet for Conduit authors');
    await expect(page.locator('.pagination .page-item.active .page-link')).toHaveText('2');

    // 4. Paging through pages 1, 2 and 3 and collecting all article titles.
    const allTitles: string[] = [];
    for (const p of [1, 2, 3]) {
      await page.goto(p === 1 ? '/' : `/?page=${p}`);
      await expect(page.locator('app-article-preview').first()).toBeVisible();
      const titles = (await page.locator('app-article-preview h1').allTextContents()).map(t => t.trim());
      allTitles.push(...titles);
    }

    // All 24 seeded articles appear exactly once across the three pages, newest first, from "Release notes for testers" to "Why we test" (SC-001).
    expect(allTitles).toHaveLength(24);
    expect(new Set(allTitles).size).toBe(24);
    expect(allTitles[0]).toBe('Release notes for testers');
    expect(allTitles[allTitles.length - 1]).toBe('Why we test');
  });

  test('Tag browsing from Popular Tags sidebar', async ({ page }) => {
    // 1. Open http://localhost:4200/ signed out and read the "Popular Tags" sidebar.
    await page.goto('/');
    await expect(page.locator('.sidebar .tag-list a')).toHaveText([
      'testing',
      'automation',
      'sqlite',
      'nodejs',
      'angular',
      'ci',
      'career',
      'playwright',
      'performance',
      'accessibility',
    ]);

    // The sidebar lists exactly these 10 tags in this order and "security" is not listed.
    await expect(page.locator('.sidebar .tag-list a', { hasText: 'security' })).toHaveCount(0);

    // 2. Click the "playwright" tag in the sidebar.
    await page.locator('.sidebar').getByRole('link', { name: 'playwright', exact: true }).click();

    // The address becomes /tag/playwright.
    await expect(page).toHaveURL(/\/tag\/playwright$/);

    // A third tab showing "playwright" appears after "Global Feed" and is selected.
    const tagTabs = visibleFeedTabs(page);
    await expect(tagTabs.last()).toContainText('playwright');
    await expect(tagTabs.last()).toHaveClass(/active/);

    // The list shows exactly 3 articles in order: "Exploratory testing sessions that actually find bugs", "Page objects or not?", "Writing your first end-to-end test".
    await expect(page.locator('app-article-preview h1')).toHaveText([
      'Exploratory testing sessions that actually find bugs',
      'Page objects or not?',
      'Writing your first end-to-end test',
    ]);

    // No page buttons are shown (only one page).
    await expect(page.locator('.pagination .page-item')).toHaveCount(0);

    // 3. Open http://localhost:4200/tag/security by address.
    await page.goto('/tag/security');
    // The list shows "Backups for SQLite, the boring way".
    await expect(page.getByRole('heading', { name: 'Backups for SQLite, the boring way', exact: true })).toBeVisible();

    // 4. Open http://localhost:4200/tag/nonexistent by address.
    await page.goto('/tag/nonexistent');
    // The page shows "No articles are here... yet." and no page buttons.
    await expect(page.locator('.empty-feed-message')).toHaveText('No articles are here... yet.');
    await expect(page.locator('.pagination .page-item')).toHaveCount(0);

    // 5. From the playwright tag page, click "Global Feed".
    await page.goto('/tag/playwright');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const globalFeedTab = visibleFeedTabs(page).filter({ hasText: 'Global Feed' });
    await globalFeedTab.click();

    // The address becomes / and the tag tab is removed.
    await expect(page).toHaveURL(/\/$/);
    await expect(visibleFeedTabs(page)).toHaveCount(1);
    await expect(visibleFeedTabs(page).first()).toHaveText('Global Feed');

    // 6. Open http://localhost:4200/tag/testing by address.
    await page.goto('/tag/testing');

    // Exactly 10 articles with the testing tag are listed and only page button "1" is shown (FR-038).
    const testingPreviews = page.locator('app-article-preview');
    await expect(testingPreviews).toHaveCount(10);
    for (let i = 0; i < 10; i++) {
      await expect(testingPreviews.nth(i).locator('.tag-list li', { hasText: 'testing' })).toHaveCount(1);
    }
    await expect(page.locator('.pagination .page-link')).toHaveText(['1']);
  });

  test('Article page: content, tags, controls and comments for signed-out visitor', async ({ page }) => {
    // 1. Open the home page and click the title of "Flaky tests: a field guide" (navigate to page 2 if needed).
    await openArticleByTitle(page, 'Flaky tests: a field guide');

    // The article page opens at /article/<slug>.
    await expect(page).toHaveURL(/\/article\/.+/);

    // The heading is "Flaky tests: a field guide".
    await expect(page.getByRole('heading', { name: 'Flaky tests: a field guide', level: 1 })).toBeVisible();

    // The author's avatar, username "alice" and date "January 9, 2026" are shown.
    const bannerMeta = page.locator('.article-page .banner app-article-meta');
    await expect(bannerMeta.locator('img').first()).toBeVisible();
    await expect(bannerMeta.locator('a.author')).toHaveText('alice');
    await expect(bannerMeta.locator('.date')).toHaveText('January 9, 2026');

    // The tags testing, automation and ci are all shown (in any order).
    const articleTags = (await page.locator('.article-content ul.tag-list li').allTextContents()).map(t => t.trim());
    expect([...articleTags].sort()).toEqual(['automation', 'ci', 'testing']);

    // "Follow alice" and "Favorite Article (4)" are shown both under the title and below the body.
    const followButtons = page.locator('app-follow-button button');
    await expect(followButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(followButtons.nth(i)).toContainText(/Follow alice/);
    }
    const favoriteButtons = page.locator('app-favorite-button button');
    await expect(favoriteButtons).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      await expect(favoriteButtons.nth(i)).toContainText('Favorite Article (4)');
    }

    // "Edit Article" and "Delete Article" are not shown.
    await expect(page.getByRole('link', { name: /Edit Article/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Delete Article/ })).toHaveCount(0);

    // 2. Scroll below the article body.
    const comments = page.locator('app-article-comment');
    await expect(comments).toHaveCount(2);

    // Two comments are listed: one by bob and one by erin, each with its text, author avatar and username linking to /profile/<username>, and a date.
    const authorNames: string[] = [];
    for (let i = 0; i < 2; i++) {
      authorNames.push((await comments.nth(i).locator('a.comment-author').nth(1).textContent())!.trim());
    }
    expect(authorNames.sort()).toEqual(['bob', 'erin']);
    for (let i = 0; i < 2; i++) {
      const comment = comments.nth(i);
      const author = (await comment.locator('a.comment-author').nth(1).textContent())!.trim();
      await expect(comment.locator('.card-text')).toContainText(/\S/);
      await expect(comment.locator('img.comment-author-img')).toBeVisible();
      await expect(comment.locator('a.comment-author').nth(1)).toHaveAttribute('href', `/profile/${author}`);
      await expect(comment.locator('a.comment-author').nth(0)).toHaveAttribute('href', `/profile/${author}`);
      await expect(comment.locator('.date-posted')).toContainText(/\d{4}/);
    }

    // Instead of a comment form, the page shows "Sign in or sign up to add comments on this article." with "Sign in" linking to /login and "sign up" linking to /register.
    const articlePage = page.locator('.article-page');
    await expect(articlePage).toContainText('Sign in or sign up to add comments on this article.');
    await expect(articlePage.getByRole('link', { name: 'Sign in', exact: true })).toHaveAttribute('href', '/login');
    await expect(articlePage.getByRole('link', { name: 'sign up', exact: true })).toHaveAttribute('href', '/register');
    await expect(articlePage.locator('textarea[placeholder="Write a comment..."]')).toHaveCount(0);

    // 3. Check the avatar image of the author alice, and inspect the avatar image of carol on another comment or article (e.g. on "Exploratory testing sessions that actually find bugs").
    // Users with seeded pictures show their picture served by the API (http://localhost:3000).
    await expect(bannerMeta.locator('img').first()).toHaveAttribute('src', /^http:\/\/localhost:3000\//);
    await expect(commentCardByAuthor(page, 'bob').locator('img.comment-author-img')).toHaveAttribute(
      'src',
      /^http:\/\/localhost:3000\//,
    );

    // A user without a picture (carol, dave or erin) shows the default avatar image /assets/default-avatar.svg in article previews, article pages and comments (FR-004).
    await expect(commentCardByAuthor(page, 'erin').locator('img.comment-author-img')).toHaveAttribute(
      'src',
      '/assets/default-avatar.svg',
    );
    await openArticleByTitle(page, 'Exploratory testing sessions that actually find bugs');
    for (const username of ['carol', 'dave', 'erin']) {
      await expect(commentCardByAuthor(page, username).locator('img.comment-author-img')).toHaveAttribute(
        'src',
        '/assets/default-avatar.svg',
      );
    }
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const carolPreview = page
      .locator('app-article-preview')
      .filter({ has: page.locator('a.author', { hasText: 'carol' }) })
      .first();
    await expect(carolPreview.locator('app-article-meta img')).toHaveAttribute('src', '/assets/default-avatar.svg');
  });

  test('Article preview content and article actions', async ({ page }) => {
    // 1. On the Global Feed page 1, inspect the preview of each article and locate "Flaky tests: a field guide" (page 2 if necessary).
    await page.goto('/');
    const previews = page.locator('app-article-preview');
    await expect(previews).toHaveCount(10);

    // Each preview shows the author's avatar and username (both linking to /profile/<username>), a date in "January 28, 2026" format, a heart button with a favourites count, the title, the description, "Read more..." and tags in alphabetical order.
    for (let i = 0; i < 10; i++) {
      const preview = previews.nth(i);
      const author = (await preview.locator('a.author').textContent())!.trim();
      expect(author.length).toBeGreaterThan(0);
      await expect(preview.locator('app-article-meta a[href^="/profile/"]').first()).toHaveAttribute(
        'href',
        `/profile/${author}`,
      );
      await expect(preview.locator('app-article-meta img')).toBeVisible();
      await expect(preview.locator('a.author')).toHaveAttribute('href', `/profile/${author}`);
      const dateText = (await preview.locator('.date').textContent())!.trim();
      expect(dateText).toMatch(
        /^(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}$/,
      );
      await expect(preview.locator('app-favorite-button button')).toHaveCount(1);
      await expect(preview.locator('app-favorite-button button')).toContainText(/\d+/);
      await expect(preview.locator('h1')).toContainText(/\S/);
      await expect(preview.locator('p')).toContainText(/\S/);
      await expect(preview.locator('a.preview-link span')).toHaveText('Read more...');
      const tags = (await preview.locator('.tag-list li').allTextContents()).map(t => t.trim());
      expect([...tags].sort()).toEqual(tags);
    }

    // "Flaky tests: a field guide" shows 4 favourites and tags "automation", "ci", "testing" in that order.
    await page.goto('/?page=2');
    const flaky = page
      .locator('app-article-preview')
      .filter({ has: page.getByRole('heading', { name: 'Flaky tests: a field guide', exact: true }) });
    await expect(flaky).toHaveCount(1);
    await expect(flaky.locator('app-favorite-button button')).toContainText('4');
    await expect(flaky.locator('.tag-list li')).toHaveText(['automation', 'ci', 'testing']);

    // 2. Click the "alice" username in a preview.
    await flaky.locator('a.author').click();
    // The app navigates to /profile/alice.
    await expect(page).toHaveURL(/\/profile\/alice$/);

    // 3. Return to the Global Feed and click an article's title.
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const firstTitle = (await page.locator('app-article-preview h1').first().textContent())!.trim();
    await page.locator('app-article-preview h1').first().click();

    // The app navigates to /article/<slug> for that article.
    await expect(page).toHaveURL(/\/article\/.+/);
    await expect(page.getByRole('heading', { name: firstTitle, level: 1 })).toBeVisible();

    // 4. Click a tag within an article preview (e.g. "testing") if the tag is a link; otherwise note this as not applicable.
    await page.goto('/');
    await expect(page.locator('app-article-preview').first()).toBeVisible();
    const testingTag = page
      .locator('app-article-preview .tag-list li')
      .filter({ hasText: 'testing' })
      .first();
    await expect(testingTag).toBeVisible();
    const tagLink = testingTag.locator('a');
    if ((await tagLink.count()) > 0) {
      // If clickable, the app opens /tag/testing listing articles with that tag.
      await tagLink.click();
      await expect(page).toHaveURL(/\/tag\/testing$/);
    } else {
      // Tags in article previews are not links, so clicking a preview tag is not applicable.
      await expect(tagLink).toHaveCount(0);
    }
  });

  test('Markdown rendering on article page', async ({ page }) => {
    // 1. Open the article "Markdown cheat sheet for Conduit authors" (Global Feed page 2).
    await openArticleByTitle(page, 'Markdown cheat sheet for Conduit authors');

    const content = page.locator('.article-content');

    // The body is rendered as Markdown: section headings "Headings", "Lists", "Code" and "Quotes and links" are visible.
    await expect(content.locator('h2')).toHaveText(['Headings', 'Lists', 'Code', 'Quotes and links']);

    // A bulleted list, a numbered list, a code block, the quote "Quality is never an accident." and a "home page" link pointing to / are present.
    await expect(content.locator('ul li')).toHaveCount(2);
    await expect(content.locator('ol li')).toHaveCount(2);
    await expect(content.locator('pre code')).toBeVisible();
    await expect(content.locator('blockquote')).toContainText('Quality is never an accident.');
    await expect(content.getByRole('link', { name: 'home page', exact: true })).toHaveAttribute('href', '/');
  });

  test('Pagination boundary: page number past the last page', async ({ page }) => {
    // 1. Open http://localhost:4200/?page=9 signed out.
    await page.goto('/?page=9');

    // The page shows "No articles are here... yet."
    await expect(page.locator('.empty-feed-message')).toHaveText('No articles are here... yet.');

    // Page buttons "1", "2" and "3" are shown, with none of them highlighted.
    await expect(page.locator('.pagination .page-link')).toHaveText(['1', '2', '3']);
    await expect(page.locator('.pagination .page-item.active')).toHaveCount(0);
  });
});
