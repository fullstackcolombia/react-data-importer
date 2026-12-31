/*
 * Manual browser measurement, not published. Paste into the console of a page that shows the
 * data-importer demo of `probar_plugins` (tab "Clientes"), in Spanish, with the tab visible.
 * Reports long tasks per phase and frame times while the table of 50 000 rows scrolls.
 */
/* global document, performance, PerformanceObserver, requestAnimationFrame, setTimeout, Event, HTMLSelectElement, MessageChannel */
(async () => {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const find = (selector, text) =>
    [...document.querySelectorAll(selector)].find((node) => node.textContent.trim() === text);
  const until = async (test) => {
    for (let i = 0; i < 1200 && !test(); i += 1) await wait(50);
    if (!test()) throw new Error('timed out');
  };
  let tasks = [];
  const observer = new PerformanceObserver((list) => tasks.push(...list.getEntries()));
  observer.observe({ entryTypes: ['longtask'] });
  const phase = async (action, done) => {
    await wait(500);
    observer.takeRecords();
    tasks = [];
    const started = performance.now();
    action();
    const clicked = performance.now();
    await until(done);
    const ms = Math.round(performance.now() - started);
    await wait(2000);
    // The task of the action itself (in the demo, generating the file) is reported apart.
    const own = tasks.filter((t) => t.startTime >= clicked).map((t) => Math.round(t.duration));
    return { ms, longest: Math.max(0, ...own), longTasks: own };
  };

  find('button', 'Clientes (NIT, pesos, fecha)').click();
  await wait(500);
  const result = { hidden: document.visibilityState };
  result.toMapping = await phase(
    () => find('button', 'Generar y cargar CSV de 50 000 filas').click(),
    () => find('h2', 'Relaciona las columnas'),
  );
  // The "Cupo" field: a number column, unused and then used again.
  const select = document.querySelectorAll('.rdi-field select')[5];
  const column = select.value;
  const choose = (value) => {
    const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    set.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };
  result.clearColumn = await phase(
    () => choose(''),
    () => select.value === '',
  );
  result.changeColumn = await phase(
    () => choose(column),
    () => select.value === column,
  );
  result.validate = await phase(
    () => find('button', 'Continuar').click(),
    () => document.querySelector('.rdi-grid'),
  );

  const grid = document.querySelector('.rdi-grid');
  const stats = (values) => {
    values.sort((a, b) => a - b);
    const at = (share) => Math.round(values[Math.floor(values.length * share)] * 10) / 10;
    return { median: at(0.5), p95: at(0.95) };
  };
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  const tick = () =>
    new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = resolve;
      channel.port2.postMessage(0);
    });
  // Work of one scroll step (script and layout), independent of the screen's refresh.
  const work = [];
  for (let i = 0; i < 150; i += 1) {
    const before = performance.now();
    grid.scrollTop += 180;
    grid.dispatchEvent(new Event('scroll'));
    await tick();
    await tick();
    grid.querySelector('.rdi-rows').getBoundingClientRect();
    work.push(performance.now() - before);
  }
  result.scrollWork = stats(work);
  // Frame times, only meaningful while Chrome is not throttling the window (not covered).
  await frame();
  const first = await frame();
  if ((await frame()) - first < 100) {
    const times = [];
    let last = await frame();
    for (let i = 0; i < 150; i += 1) {
      grid.scrollTop += 180;
      const now = await frame();
      times.push(now - last);
      last = now;
    }
    result.scrollFrames = stats(times);
  } else result.scrollFrames = 'window throttled: bring it to the front';
  observer.disconnect();
  return result;
})();
