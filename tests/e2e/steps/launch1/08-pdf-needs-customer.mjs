// Previewing the PDF without a customer is refused (#51)

export default async function (t) {
  const { win, step } = t;

  await step('previewing the PDF without a customer is refused (#51)', async () => {
    await win.evaluate(() => { location.hash = '#/quotes/new'; });
    await win.waitForSelector('#qb-customer');
    await win.fill('.item-row input[aria-label=Item]', 'Strap');
    await win.fill('.item-row input[aria-label="Unit price"]', '10');
    await win.click('button:has-text("Preview PDF")');
    await win.waitForSelector('.toast-err:has-text("customer")');
  });
}
