import { test, expect, type Page } from "@playwright/test";

// The game's buttons are Phaser Text objects whose hover effect calls
// `Text.setStyle({ backgroundColor })` with a *partial* style. Phaser 4.3
// changed `Text.setStyle` to also apply `padding`/`lineSpacing`/
// `letterSpacing` from the style it's given, so this guards against a Phaser
// bump that makes a partial `setStyle` reset the button's padding or font
// (which would shrink the button and shift its hit area on hover).

interface ButtonState {
  width: number;
  height: number;
  backgroundColor: string;
  fontSize: string;
  padding: { left: number; right: number; top: number; bottom: number };
}

async function waitForScene(page: Page, key: string): Promise<void> {
  await page.waitForFunction(
    (sceneKey) =>
      Boolean(
        (
          window as unknown as { __PHASER_GAME__?: Phaser.Game }
        ).__PHASER_GAME__?.scene.isActive(sceneKey)
      ),
    key
  );
}

async function getSettingsButton(page: Page): Promise<ButtonState> {
  return page.evaluate(() => {
    const game = (window as unknown as { __PHASER_GAME__: Phaser.Game })
      .__PHASER_GAME__;
    const scene = game.scene.getScene("MainMenuScene") as unknown as {
      settingsButton: Phaser.GameObjects.Text;
    };
    const button = scene.settingsButton;
    const bounds = button.getBounds();
    return {
      width: bounds.width,
      height: bounds.height,
      backgroundColor: String(button.style.backgroundColor),
      fontSize: String(button.style.fontSize),
      padding: {
        left: button.padding.left ?? 0,
        right: button.padding.right ?? 0,
        top: button.padding.top ?? 0,
        bottom: button.padding.bottom ?? 0,
      },
    };
  });
}

test("hovering a button changes only its background, not its size", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("/");
  await waitForScene(page, "MainMenuScene");

  const before = await getSettingsButton(page);
  expect(before.backgroundColor).toBe("#424242");
  expect(before.padding).toEqual({ left: 10, right: 10, top: 6, bottom: 6 });

  const canvasBox = await page.locator("canvas").boundingBox();
  if (!canvasBox) throw new Error("canvas not found");
  const bounds = await page.evaluate(() => {
    const game = (window as unknown as { __PHASER_GAME__: Phaser.Game })
      .__PHASER_GAME__;
    const scene = game.scene.getScene("MainMenuScene") as unknown as {
      getTestBounds: () => Record<
        string,
        { x: number; y: number; width: number; height: number }
      >;
    };
    return scene.getTestBounds()["settingsButton"];
  });
  if (!bounds) throw new Error("settingsButton bounds not found");
  const centre = {
    x: canvasBox.x + bounds.x + bounds.width / 2,
    y: canvasBox.y + bounds.y + bounds.height / 2,
  };

  // Hover.
  await page.mouse.move(centre.x, centre.y);
  await expect
    .poll(async () => (await getSettingsButton(page)).backgroundColor)
    .toBe("#616161");
  const hovered = await getSettingsButton(page);
  expect(hovered.width).toBe(before.width);
  expect(hovered.height).toBe(before.height);
  expect(hovered.fontSize).toBe(before.fontSize);
  expect(hovered.padding).toEqual(before.padding);

  // Un-hover.
  await page.mouse.move(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height - 5);
  await expect
    .poll(async () => (await getSettingsButton(page)).backgroundColor)
    .toBe("#424242");
  const after = await getSettingsButton(page);
  expect(after.width).toBe(before.width);
  expect(after.height).toBe(before.height);
  expect(after.padding).toEqual(before.padding);
});
