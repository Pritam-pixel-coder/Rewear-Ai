import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const width of [1360, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://localhost:3000/", { waitUntil: "networkidle" });
    if (process.env.CAPTURES)
      await page.screenshot({
        path: process.env.CAPTURES + "/" + width + ".jpg",
      });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Next outfit");
    await click("View outfit");
    await page.getByText("Black maxi skirt").waitFor();
    await page.keyboard.press("Escape");
    await click("Shoes");
    assert.equal(await page.locator("article").count(), 2);
    await click("Favorite Penny Loafers");
    await click("Favorites");
    await page.locator("article").first().waitFor();
    await click("Add item");
    await page.locator("input[type=file]").setInputFiles("public/61.jpg");
    await page.locator("[name=name]").fill("Test knit");
    await click("Save item");
    await page.getByText("Test knit").waitFor();
    await page.reload();
    await click("Test knit Tops");
    await page.locator("[name=price]").fill("36");
    await page.locator("[name=color]").fill("Green");
    await click("Save changes");
    await click("Test knit Tops");
    await click("Worn today");
    await page.locator("dialog.modal").waitFor({ state: "hidden" });
    await page.goto("http://localhost:3000/analytics");
    await page.getByText("$36.00", { exact: true }).waitFor();
    await page.goto("http://localhost:3000/");
    await click("Test knit Tops");
    await click("Delete from browser");
    await page.getByText("Test knit").first().waitFor({ state: "hidden" });
    await page.getByText("View all").click();
    await page.getByRole("searchbox").fill("Loafer");
    await page.waitForFunction(
      () => document.querySelectorAll("article").length === 1,
    );
    await page.goto("http://localhost:3000/studio");
    await page.getByRole("heading", { name: "Virtual Studio" }).waitFor();
    await page.getByRole("button", { name: /Lilac Sweater/ }).click();
    assert.equal(
      await page.getByRole("button", { name: /Lilac Sweater/ }).getAttribute("aria-pressed"),
      "true",
    );
    await page.locator("input[type=file]").setInputFiles("public/275.jpg");
    await page.getByRole("button", { name: "Delete photo" }).waitFor();
    await page.getByRole("checkbox").check();
    await page.getByRole("link", { name: "Sign in to try on" }).waitFor();
    await page.getByRole("button", { name: "Delete photo" }).click();
    assert.equal(
      await page.getByRole("button", { name: "Delete photo" }).count(),
      0,
    );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.goto("http://localhost:3000/stylist");
    await page.locator("[name=request]").fill("Cold office");
    await click("Suggest outfit");
    await page.getByRole("link", { name: "Try full fit in Studio" }).click();
    await page.getByRole("button", { name: /Recommended fit/ }).waitFor();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.goto("http://localhost:3000/stylist");
    await page.locator("[name=request]").fill("Cold office");
    await click("Suggest outfit");
    await click("Plan for today");
    await page.getByText("Added to calendar").waitFor();
    await page.goto("http://localhost:3000/calendar");
    await click("Mark worn");
    await page.getByText("Worn", { exact: true }).waitFor();
    await page.goto("http://localhost:3000/shopping");
    await page.locator("input[type=file]").setInputFiles("public/61.jpg");
    await page.locator("[name=name]").fill("New piece");
    await page.locator("[name=price]").fill("75");
    await click("Check compatibility");
    await click("I decided to skip this purchase");
    await page.getByText("Recorded in analytics").waitFor();
    await page.goto("http://localhost:3000/analytics");
    await page.getByText("New piece", { exact: true }).waitFor();
    assert.match(await page.locator("body").innerText(), /decisions · \$75.00/);
    await click("Undo skip");
    await page.goto("http://localhost:3000/revival");
    await click("Plan for today");
    await page.getByText("Added to calendar").waitFor();
    assert.deepEqual(errors, []);
    console.log("Passed", width);
  }
} finally {
  await browser.close();
}
