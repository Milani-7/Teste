// Teste de ponta a ponta no navegador: cria a civilização, avança, verifica painel,
// documentário, busca, famílias, gerações, instituições, salvar/carregar e experimento.
const { chromium } = require('playwright');
const url = process.argv[2] || 'http://localhost:8765/index.html';
const out = process.argv[3] || '/tmp/claude-0/shots';
const POP = process.env.POP || '20000';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(url);
  await page.click('#btn-new');
  await page.selectOption('select[name=popSize]', POP === '100000' ? '100000' : '20000');
  await page.fill('input[name=seed]', 'e2e');
  await page.click('#new-ok');
  await page.waitForFunction(() => document.querySelector('#year').textContent === '0', null, { timeout: 60000 });
  // cidade
  await page.click('.tab[data-tab=city]');
  await page.waitForTimeout(1500);
  const cityOk = await page.evaluate(() => { const c = window.__PT_APP__.cityView; return c && c.frame && c.city.sprites.size; });
  console.log('Moradores na cidade:', cityOk);
  await page.screenshot({ path: out + '/city.png' });
  await page.click('.tab[data-tab=dash]');
  await page.click('.step[data-years="10"]');
  await page.waitForFunction(() => document.querySelector('#year').textContent === '10' && !document.querySelector('#btn-pause').disabled === false, null, { timeout: 120000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: out + '/dash.png', fullPage: true });
  const kpi = await page.textContent('[data-k="population"]');
  console.log('KPI população:', kpi);
  // play/pause contínuo
  await page.click('#btn-play');
  await page.waitForTimeout(2500);
  await page.click('#btn-pause');
  await page.waitForFunction(() => document.querySelector('#btn-pause').disabled, null, { timeout: 30000 });
  const y = await page.textContent('#year');
  console.log('Ano após play/pausa:', y);
  // linha do tempo
  await page.click('.tab[data-tab=timeline]');
  await page.waitForTimeout(300);
  const nEv = await page.$$eval('#events details', (d) => d.length);
  console.log('Eventos exibidos:', nEv);
  await page.click('#events details summary');
  await page.screenshot({ path: out + '/timeline.png' });
  // documentário
  await page.click('.tab[data-tab=doc]');
  const nEp = await page.$$eval('#ep-list li', (d) => d.length);
  console.log('Episódios:', nEp);
  await page.uncheck('#doc-voice');
  await page.click('#ep-list li');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + '/doc1.png' });
  for (let k = 0; k < 4; k++) { await page.click('#doc-next'); await page.waitForTimeout(1200); }
  await page.screenshot({ path: out + '/doc2.png' });
  for (let k = 0; k < 6; k++) { await page.click('#doc-next'); await page.waitForTimeout(900); }
  await page.screenshot({ path: out + '/doc3.png' });
  await page.click('#doc-play'); await page.waitForTimeout(500); await page.click('#doc-play');
  // indivíduos
  await page.click('.tab[data-tab=people]');
  await page.fill('#search-form input[name=text]', 'silva');
  await page.click('#search-form button[type=submit]');
  await page.waitForSelector('#results tr[data-id]');
  await page.click('#results tr[data-id]');
  await page.waitForSelector('#follow');
  await page.screenshot({ path: out + '/person.png', fullPage: true });
  await page.click('#follow');
  await page.waitForSelector('.ll-row .ll-bar');
  await page.screenshot({ path: out + '/family.png' });
  // gerações
  await page.click('.tab[data-tab=gens]');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: out + '/gens.png' });
  // instituições
  await page.click('.tab[data-tab=inst]');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: out + '/inst.png', fullPage: true });
  // metodologia
  await page.click('.tab[data-tab=method]');
  await page.screenshot({ path: out + '/method.png' });
  // salvar e carregar
  await page.click('.tab[data-tab=dash]');
  page.once('dialog', (d) => d.accept('teste-e2e'));
  await page.click('#btn-save');
  await page.waitForFunction(() => document.querySelector('#busy').hidden, null, { timeout: 60000 });
  const yearBefore = await page.textContent('#year');
  await page.click('.step[data-years="1"]');
  await page.waitForFunction((yb) => document.querySelector('#year').textContent === String(+yb + 1), yearBefore, { timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('#btn-save').disabled, null, { timeout: 60000 });
  await page.click('#btn-load');
  await page.click('[data-load="teste-e2e"]');
  await page.waitForFunction((yb) => document.querySelector('#year').textContent === yb, yearBefore, { timeout: 60000 });
  console.log('Carregado de volta no ano', await page.textContent('#year'));
  // experimento pequeno
  await page.click('.tab[data-tab=exp]');
  await page.fill('#exp-form input[name=seeds]', 'x, y');
  await page.fill('#exp-form input[name=years]', '15');
  await page.selectOption('#exp-form select[name=pop]', '10000');
  await page.click('#exp-run');
  await page.waitForFunction(() => /concluído|erro/.test(document.querySelector('#exp-progress').textContent), null, { timeout: 180000 });
  console.log('Experimento:', await page.textContent('#exp-progress'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + '/exp.png', fullPage: true });
  // celular
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('.tab[data-tab=dash]');
  await page.waitForTimeout(600);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log('Excesso horizontal no celular (px):', overflow);
  await page.screenshot({ path: out + '/mobile.png' });
  console.log('Erros no console:', errors.length ? errors : 'nenhum');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
