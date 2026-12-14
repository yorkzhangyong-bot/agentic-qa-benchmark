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

test.describe('Comments', () => {
  test('Seeded comments display on article page', async ({ page }) => {
    // 1. Signed out, open "Exploratory testing sessions that actually find bugs".
    await openArticleByTitle(page, 'Exploratory testing sessions that actually find bugs');

    // 5 comments are listed: two by bob and one each by carol, dave and erin.
    const comments = page.locator('app-article-comment');
    await expect(comments).toHaveCount(5);
    const authors: string[] = [];
    for (let i = 0; i < 5; i++) {
      authors.push((await comments.nth(i).locator('a.comment-author').nth(1).textContent())!.trim());
    }
    expect(authors.sort()).toEqual(['bob', 'bob', 'carol', 'dave', 'erin']);

    // All comments are dated January 27, 2026 and include "We tried this last sprint and found three bugs in the editor."
    for (let i = 0; i < 5; i++) {
      await expect(comments.nth(i).locator('.date-posted')).toHaveText('January 27, 2026');
    }
    await expect(page.locator('.article-page')).toContainText(
      'We tried this last sprint and found three bugs in the editor.',
    );

    // Each comment shows its text, the commenter's avatar and a username linking to /profile/<username>.
    for (let i = 0; i < 5; i++) {
      const comment = comments.nth(i);
      const author = (await comment.locator('a.comment-author').nth(1).textContent())!.trim();
      await expect(comment.locator('.card-text')).toContainText(/\S/);
      await expect(comment.locator('img.comment-author-img')).toBeVisible();
      await expect(comment.locator('a.comment-author').nth(1)).toHaveText(author);
      await expect(comment.locator('a.comment-author').nth(1)).toHaveAttribute('href', `/profile/${author}`);
    }
  });

  test('Signed-in user posts a comment and it persists after reload', async ({ page }) => {
    const commentText = 'Great checklist, bookmarking this.';

    // 1. Sign in as alice and open an article page (e.g. "Keyboard navigation checklist").
    await signIn(page);
    await openArticleByTitle(page, 'Keyboard navigation checklist');

    // A comment box with placeholder "Write a comment...", alice's avatar and a "Post Comment" button are shown.
    const commentBox = page.getByPlaceholder('Write a comment...');
    await expect(commentBox).toBeVisible();
    await expect(page.locator('form.comment-form img.comment-author-img')).toHaveAttribute(
      'src',
      /^http:\/\/localhost:3000\/images\/demo-avatar\.png/,
    );
    const postButton = page.getByRole('button', { name: 'Post Comment' });
    await expect(postButton).toBeVisible();

    // 2. Type "Great checklist, bookmarking this." in the comment box and click "Post Comment".
    await commentBox.fill(commentText);
    await postButton.click();

    // The comment appears in the comment list under "alice" straight away.
    const newComment = page.locator('app-article-comment').filter({ hasText: commentText });
    await expect(newComment).toHaveCount(1);
    await expect(newComment.locator('a.comment-author').nth(1)).toHaveText('alice');

    // The comment box is emptied.
    await expect(commentBox).toHaveValue('');

    // 3. Reload the page.
    await page.reload();

    // The comment is still listed under "alice" (FR-058).
    const reloadedComment = page.locator('app-article-comment').filter({ hasText: commentText });
    await expect(reloadedComment).toHaveCount(1);
    await expect(reloadedComment.locator('a.comment-author').nth(1)).toHaveText('alice');

    // 4. Click the trash icon on the new comment to clean up.
    let dialogAppeared = false;
    page.on('dialog', async dialog => {
      dialogAppeared = true;
      await dialog.dismiss();
    });
    await reloadedComment.locator('.mod-options i.ion-trash-a').click();

    // The comment disappears immediately without a confirmation.
    await expect(reloadedComment).toHaveCount(0);
    expect(dialogAppeared).toBe(false);
  });

  test('Delete own comment and reload; trash icon only on own comments', async ({ page }) => {
    // 1. Sign in as bob and open "Exploratory testing sessions that actually find bugs".
    await signIn(page, 'bob@example.com');
    await openArticleByTitle(page, 'Exploratory testing sessions that actually find bugs');
    const comments = page.locator('app-article-comment');
    await expect(comments).toHaveCount(5);

    // Trash icons appear only on bob's own comments (two comments), not on comments by carol, dave or erin.
    let bobComments = 0;
    for (let i = 0; i < 5; i++) {
      const card = comments.nth(i);
      const author = (await card.locator('a.comment-author').nth(1).textContent())!.trim();
      if (author === 'bob') {
        bobComments++;
        await expect(card.locator('.mod-options i.ion-trash-a')).toHaveCount(1);
      } else {
        await expect(card.locator('.mod-options i.ion-trash-a')).toHaveCount(0);
      }
    }
    expect(bobComments).toBe(2);

    // 2. Click the trash icon on one of bob's comments.
    const targetCard = commentCardByAuthor(page, 'bob');
    const targetText = (await targetCard.locator('.card-text').textContent())!.trim();
    let dialogAppeared = false;
    page.on('dialog', async dialog => {
      dialogAppeared = true;
      await dialog.dismiss();
    });
    await targetCard.locator('.mod-options i.ion-trash-a').click();

    // The comment disappears immediately with no confirmation (FR-060).
    await expect(page.locator('app-article-comment')).toHaveCount(4);
    await expect(page.locator('app-article-comment').filter({ hasText: targetText })).toHaveCount(0);
    expect(dialogAppeared).toBe(false);

    // 3. Reload the page.
    await page.reload();

    // The deleted comment is still gone.
    await expect(page.locator('app-article-comment')).toHaveCount(4);
    await expect(page.locator('app-article-comment').filter({ hasText: targetText })).toHaveCount(0);
  });

  test('Posting an empty or whitespace-only comment shows error and adds nothing', async ({ page }) => {
    // 1. Sign in as alice, open an article page and click "Post Comment" with an empty comment box.
    await signIn(page);
    await openArticleByTitle(page, 'Flaky tests: a field guide');
    const comments = page.locator('app-article-comment');
    await expect(comments).toHaveCount(2);
    const beforeCount = await comments.count();
    const postButton = page.getByRole('button', { name: 'Post Comment' });
    const responsePromise = page.waitForResponse(
      response =>
        response.request().method() === 'POST' &&
        response.url().includes('/api/articles/') &&
        response.url().endsWith('/comments'),
    );
    await postButton.click();
    const response = await responsePromise;
    expect(response.status()).toBe(422);

    // The page shows "body can't be blank".
    await expect(page.locator('.error-messages li').first()).toContainText("body can't be blank");

    // No comment is added.
    await expect(comments).toHaveCount(beforeCount);

    // 2. Type three spaces in the comment box and click "Post Comment".
    const commentBox = page.getByPlaceholder('Write a comment...');
    await commentBox.fill('   ');
    const responsePromise2 = page.waitForResponse(
      response =>
        response.request().method() === 'POST' &&
        response.url().includes('/api/articles/') &&
        response.url().endsWith('/comments'),
    );
    await postButton.click();
    const response2 = await responsePromise2;
    expect(response2.status()).toBe(422);

    // The page shows "body can't be blank".
    await expect(page.locator('.error-messages li').first()).toContainText("body can't be blank");

    // No comment is added (FR-059).
    await expect(comments).toHaveCount(beforeCount);
  });
});
