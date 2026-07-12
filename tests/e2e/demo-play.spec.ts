import { test, expect } from '@playwright/test';

test.describe('Wulu Demo — 对弈模式', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/demo/');
    await page.waitForSelector('canvas', { timeout: 5000 });
  });

  test('页面加载后显示棋盘', async ({ page }) => {
    // 应显示标题
    await expect(page.locator('h1')).toHaveText('Wulu 乌鹭');

    // 应显示 4 个 Canvas 层
    const canvases = await page.locator('canvas').all();
    expect(canvases.length).toBe(4);
  });

  test('初始手数为 0', async ({ page }) => {
    const moveNumber = page.locator('#move-number');
    await expect(moveNumber).toContainText('0');
  });

  test('初始为黑方', async ({ page }) => {
    const currentPlayer = page.locator('#current-player');
    await expect(currentPlayer).toContainText('黑方');
  });

  test('点击棋盘可落子', async ({ page }) => {
    const container = page.locator('#board-container');
    const box = await container.boundingBox();
    expect(box).toBeTruthy();

    // 点击棋盘中心附近
    await container.click({ position: { x: box!.width / 2, y: box!.height / 2 } });

    // 手数应变为 1
    const moveNumber = page.locator('#move-number');
    await expect(moveNumber).toContainText('1');

    // 应切换为白方
    const currentPlayer = page.locator('#current-player');
    await expect(currentPlayer).toContainText('白方');
  });

  test('悔棋按钮可撤销落子', async ({ page }) => {
    const container = page.locator('#board-container');
    const box = await container.boundingBox();
    await container.click({ position: { x: box!.width / 2, y: box!.height / 2 } });

    // 点击悔棋
    await page.locator('#btn-undo').click();

    const moveNumber = page.locator('#move-number');
    await expect(moveNumber).toContainText('0');
  });

  test('停一手按钮切换回合', async ({ page }) => {
    await page.locator('#btn-pass').click();
    const currentPlayer = page.locator('#current-player');
    await expect(currentPlayer).toContainText('白方');
  });

  test('认输按钮弹出提示', async ({ page }) => {
    await page.locator('#btn-resign').click();
    const toast = page.locator('.toast.resign');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('黑方认输');
  });

  test('主题切换有效', async ({ page }) => {
    // 点击深榧主题
    await page.locator('button[data-theme="kaya-dark"]').click();

    // 主题按钮应高亮
    await expect(page.locator('button[data-theme="kaya-dark"]')).toHaveClass(/active/);
  });

  test('切换棋盘大小', async ({ page }) => {
    // 切换到 9×9
    await page.locator('button[data-size="9"]').click();
    await expect(page.locator('button[data-size="9"]')).toHaveClass(/active/);
  });

  test('连续落子交替正确', async ({ page }) => {
    const container = page.locator('#board-container');
    const box = await container.boundingBox();

    // 5 手连续落子
    for (let i = 0; i < 5; i++) {
      await container.click({ position: { x: 100 + i * 40, y: box!.height / 2 } });
    }

    const moveNumber = page.locator('#move-number');
    await expect(moveNumber).toContainText('5');
  });
});