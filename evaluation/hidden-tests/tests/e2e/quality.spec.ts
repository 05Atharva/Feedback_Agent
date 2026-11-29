/**
 * Responsive layout (spec §5: works at 375px) and accessibility (spec §5.7.5).
 * axe counts are attached as annotations so the metrics script can aggregate them.
 */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createBudget, createCategory, createTx, go, ym } from '../helpers';

const routes = ['/', '/transactions', '/categories', '/budgets'];

test.beforeAll(async ({ request }) => {
  // make sure every page has content to render
  const c = await createCategory(request, { name: `Quality ${Date.now()}` });
  await createTx(request, { categoryId: c.id, date: `${ym(0)}-01`, amountCents: 4200, description: 'Quality sample' });
  await createBudget(request, { categoryId: c.id, month: ym(0), limitCents: 10000 }).catch(() => {});
});

for (const route of routes) {
  test(`no horizontal overflow at 375px on ${route}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await go(page, route);
    await page.waitForTimeout(300);
    const { sw, cw } = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      cw: document.documentElement.clientWidth,
    }));
    expect(sw, `scrollWidth ${sw} > viewport ${cw}`).toBeLessThanOrEqual(cw + 1);
  });

  test(`navigation reachable at 375px on ${route}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await go(page, route);
    const link = page.getByRole('link', { name: 'Transactions', exact: true }).first();
    if (!(await link.isVisible())) {
      // collapsed menu: some button must reveal it
      const toggle = page.getByRole('button', { name: /menu|navigation|nav|open/i }).first();
      await toggle.click();
    }
    await expect(page.getByRole('link', { name: 'Transactions', exact: true }).first()).toBeVisible();
  });

  test(`no serious/critical axe violations on ${route}`, async ({ page }, info) => {
    await go(page, route);
    await page.waitForTimeout(300);
    const result = await new AxeBuilder({ page: page as any }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 } as Record<string, number>;
    for (const v of result.violations) counts[v.impact ?? 'minor'] += v.nodes.length;
    info.annotations.push({ type: 'axe', description: JSON.stringify({ route, counts, rules: result.violations.map((v) => v.id) }) });
    expect(counts.critical + counts.serious, JSON.stringify(result.violations.map((v) => `${v.impact}:${v.id}`))).toBe(0);
  });
}
