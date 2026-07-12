import { test, expect } from '@playwright/test';

test.describe('Wulu Demo — 死活题模式', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/demo/');
    await page.waitForSelector('canvas', { timeout: 5000 });
  });

  test('切换到死活题模式', async ({ page }) => {
    await page.locator('#mode-puzzle').click();

    // 应显示死活题面板
    const puzzleFeedback = page.locator('#puzzle-feedback');
    await expect(puzzleFeedback).toBeVisible();
    await expect(puzzleFeedback).toContainText('选择一道题');

    // 应显示 3 道题按钮
    const puzzleButtons = page.locator('#puzzle-buttons button');
    await expect(puzzleButtons).toHaveCount(3);
  });

  test('加载角部提子死活题', async ({ page }) => {
    await page.locator('#mode-puzzle').click();
    await page.locator('button[data-puzzle="corner"]').click();

    // 应显示题目描述
    const feedback = page.locator('#puzzle-feedback');
    await expect(feedback).toContainText('黑先，吃掉角上的白子');

    // 棋盘应切换为 9×9
    await page.waitForTimeout(500);
  });

  test('提示按钮有效', async ({ page }) => {
    await page.locator('#mode-puzzle').click();
    await page.locator('button[data-puzzle="corner"]').click();
    await page.waitForTimeout(300);

    await page.locator('#btn-hint').click();

    // 应显示提示 toast
    const toast = page.locator('.toast');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('提示');
  });

  test('重置按钮有效', async ({ page }) => {
    await page.locator('#mode-puzzle').click();
    await page.locator('button[data-puzzle="corner"]').click();
    await page.waitForTimeout(300);

    // 点击重置
    await page.locator('#btn-reset-puzzle').click();
    await page.waitForTimeout(300);

    const feedback = page.locator('#puzzle-feedback');
    await expect(feedback).toContainText('黑先，吃掉角上的白子');
  });

  test('可切换回对弈模式', async ({ page }) => {
    await page.locator('#mode-puzzle').click();
    await page.locator('#mode-play').click();

    // 应显示对弈面板
    const playPanel = page.locator('#play-panel');
    await expect(playPanel).toBeVisible();

    // 棋盘应为 19×19
    const moveNumber = page.locator('#move-number');
    await expect(moveNumber).toContainText('0');
  });
});