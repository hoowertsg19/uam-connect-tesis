// Playwright CLI run-code. Use only with the synthetic S09 lab and its setup
// helpers (page.s07 and page.s09). No application code or DOM value is patched.
async (page) => {
  const qa = page.s07;
  const route = `/company-vacancies/${page.s09.jobA}/applicants`;
  const field = page.getByRole('textbox', {name:/^Buscar candidatos(?:\s|$)/});
  const clear = page.getByRole('button', {name:'Limpiar búsqueda', exact:true});
  const participant = page.getByRole('button', {name:'Luis Sintético Laboratorio', exact:true});
  const other = page.getByRole('button', {name:/^Carga S09 /}).first();
  const rounds = [], extra = [];
  const focusIsEditor = () => page.evaluate(() => document.activeElement?.tagName === 'INPUT');
  try {
    await qa.go(page, route);
    await other.waitFor();
    for (let run=1; run<=30; run++) {
      // Preserve the previous reproduction: click the editor, type, then
      // clear by pointer. Never use keyboard clearing as a fallback here.
      await qa.type(page, field, 'Laboratorio');
      for (let frame=0; frame<5; frame++) await qa.frame(page);
      const typed = (await field.inputValue()) === 'Laboratorio';
      const filtered = await participant.isVisible() && !await other.count();
      const enabled = await clear.isEnabled();
      if (!typed || !filtered || !enabled) {
        rounds.push({run,result:'FAIL',typed,filtered,enabled});
        break;
      }
      await clear.click();
      for (let frame=0; frame<5; frame++) await qa.frame(page);
      const emptied = (await field.inputValue()) === '' && !await clear.isEnabled();
      const restoredRows = await other.isVisible();
      const focus = await focusIsEditor();
      rounds.push({run,result:emptied&&restoredRows&&focus?'PASS':'FAIL',typed,filtered,enabled,emptied,restoredRows,focus});
      if (!emptied || !restoredRows || !focus) break;
    }
    if (rounds.length !== 30 || rounds.some(row=>row.result!=='PASS')) return {result:'FAIL',rounds,extra};

    await field.click(); await qa.frame(page);
    await page.keyboard.type('xLaboratorio', {delay:5});
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Delete');
    await participant.waitFor();
    extra.push({case:'rapid typing and selection replacement',result:(await field.inputValue())==='Laboratorio'?'PASS':'FAIL'});

    await page.keyboard.press('Tab'); await qa.frame(page);
    const tabFocus = await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || '').trim()==='Limpiar búsqueda');
    await page.keyboard.press('Enter'); await qa.frame(page); await qa.frame(page);
    extra.push({case:'Tab Enter and focus return',result:tabFocus&&await focusIsEditor()&&(await field.inputValue())===''&&!await clear.isEnabled()?'PASS':'FAIL'});

    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.imeSetComposition', {text:'Labo',selectionStart:4,selectionEnd:4});
      await cdp.send('Input.imeSetComposition', {text:'Laboratorio',selectionStart:11,selectionEnd:11});
      await cdp.send('Input.insertText', {text:'Laboratorio'});
    } finally { await cdp.detach(); }
    await participant.waitFor();
    extra.push({case:'Chrome IME composition and commit',result:(await field.inputValue())==='Laboratorio'&&await clear.isEnabled()&&!await other.count()?'PASS':'FAIL'});
    return {result:extra.every(row=>row.result==='PASS')?'PASS':'FAIL',rounds,extra};
  } catch(error) { return {result:'FAIL',error:error.message,rounds,extra}; }
}
