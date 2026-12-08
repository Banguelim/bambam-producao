// Retorno — "Reimprimir nota" (só notas que ainda NÃO deram entrada de retorno).
//
// NÃO substitui nada do retorno.js: precisa ser carregado DEPOIS dele no retorno.html.
// Usa a lista de notas que a tela Retorno já carrega (todasNotasCache) — não faz leitura
// nova no Firebase para buscar.
(function () {
  'use strict';

  // ---------- visual ----------
  const css = `
    .reimp-box { background: var(--surface-2); border: 0.5px solid var(--border); border-radius: 8px; padding: 12px 14px; margin-bottom: 12px; }
    .reimp-box .reimp-linha { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .reimp-box .reimp-res { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; }
    .reimp-box .reimp-vazio { color: var(--text-muted); font-size: 12px; padding: 4px 2px; }
    .reimp-item { display: flex; align-items: center; gap: 10px; padding: 7px 10px; background: var(--surface-1); border: 0.5px solid var(--border); border-radius: 5px; font-size: 12px; }
    .reimp-item .num { font-weight: 800; color: var(--text-accent); font-size: 13px; min-width: 55px; }
    .reimp-item .cost { font-weight: 700; color: var(--text-primary); min-width: 100px; }
    .reimp-item .det { flex: 1; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .reimp-item .val { font-weight: 700; color: var(--success); min-width: 85px; text-align: right; }
    .reimp-item .tag-aguarda { color: var(--warning); font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.3px; }
    .reimp-item .btn-imp-mini { padding: 4px 9px; border-radius: 4px; font-size: 10px; font-weight: 700; cursor: pointer; border: 0.5px solid var(--border); background: none; color: var(--text-secondary); }
    .reimp-item .btn-imp-mini:hover { color: var(--text-primary); border-color: var(--border-accent); }

    .imp-modal { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.85); display: none; align-items: center; justify-content: center; z-index: 2000; padding: 20px; }
    .imp-modal.visivel { display: flex; }
    .imp-caixa { background: white; color: #000; border-radius: 10px; padding: 18px 22px; max-width: 620px; width: 100%; max-height: 92vh; overflow-y: auto; box-shadow: 0 20px 60px rgba(0,0,0,0.6); font-family: 'Courier New', ui-monospace, monospace; }
    .imp-caixa .imp-num { font-size: 12px; font-weight: 700; color: #444; text-align: right; margin-bottom: 6px; }
    .imp-caixa table { width: 100%; border-collapse: collapse; font-size: 11px; }
    .imp-caixa table td, .imp-caixa table th { border: 1px solid #000; padding: 4px 6px; text-align: center; vertical-align: middle; }
    .imp-caixa table th { font-weight: 700; font-size: 10px; letter-spacing: 0.5px; background: white; }
    .imp-caixa table .tam-cel { font-weight: 700; font-size: 22px; }
    .imp-caixa table .esq { text-align: left; }
    .imp-caixa table .cores-linha { text-align: left; padding: 5px 6px; font-size: 11px; font-weight: 600; }
    .imp-caixa table .rot-chegada { text-align: left; font-weight: 700; letter-spacing: 0.5px; font-size: 11px; padding: 4px 6px; }
    .imp-caixa table .row-vazio td { height: 28px; }
    .imp-caixa table .destaque { font-weight: 700; font-size: 13px; }
    .imp-caixa .imp-botoes { display: flex; gap: 10px; justify-content: flex-end; margin-top: 14px; padding-top: 10px; border-top: 1px solid #ddd; }
    .imp-caixa .imp-btn { padding: 9px 20px; border: none; border-radius: 6px; cursor: pointer; font-weight: 700; font-size: 13px; }
    .imp-caixa .imp-btn.preto { background: #000; color: white; }
    .imp-caixa .imp-btn.preto:hover { background: #333; }
    .imp-caixa .imp-btn.cinza { background: #888; color: white; }
    @media print {
      body * { visibility: hidden; }
      .imp-modal, .imp-modal * { visibility: visible; }
      .imp-modal { position: absolute; background: white; padding: 0; display: block !important; top: 0; left: 0; right: 0; }
      .imp-caixa { box-shadow: none; padding: 6mm 8mm; max-height: none; overflow: visible; max-width: 100%; }
      .imp-botoes { display: none !important; }
      @page { margin: 8mm; }
    }
  `;
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);

  // ---------- caixa de busca (entra logo abaixo dos filtros de costureira/lote) ----------
  const box = document.createElement('div');
  box.className = 'reimp-box';
  box.innerHTML = `
    <div class="reimp-linha">
      <label class="lbl" style="margin:0;white-space:nowrap">🖨️ Reimprimir nota <span style="color:var(--text-muted);font-weight:500;text-transform:none">(só as que ainda não deram entrada de retorno)</span></label>
      <input id="busca-reimprimir" placeholder="nº da nota, lote ou nome da costureira" style="flex:1;min-width:220px;padding:8px 10px;font-size:13px">
      <button class="btn btn-secondary" id="btn-buscar-reimprimir" style="padding:8px 16px">🔎 Buscar</button>
    </div>
    <div class="reimp-res" id="resultado-reimprimir"></div>
  `;
  const filtros = document.querySelector('.busca-cruzada');
  if (filtros && filtros.parentNode) filtros.parentNode.insertBefore(box, filtros.nextSibling);
  else document.querySelector('.wrap').appendChild(box);

  // ---------- busca (usa as notas que a tela já carregou) ----------
  const semRetorno = n => !n.retorno_finalizado && calcularTotalChegou(n) === 0;

  function resumoTamanhos(n) {
    const porTam = {};
    TAMS.forEach(t => porTam[t] = 0);
    (n.itens || []).forEach(i => { porTam[i.tam] = (porTam[i.tam] || 0) + i.qtd; });
    return TAMS.filter(t => porTam[t]).map(t => `${t}${porTam[t]}`).join(' ');
  }

  function bate(n, termo, num4) {
    return (num4 && n.numero === num4) ||
      (n.lote || '').toUpperCase() === termo ||
      `${n.lote}/${n.ref}`.toUpperCase().includes(termo) ||
      (n.costureira || '').toUpperCase().includes(termo);
  }

  function buscar() {
    const termoOrig = document.getElementById('busca-reimprimir').value.trim();
    const res = document.getElementById('resultado-reimprimir');
    if (!termoOrig) { res.innerHTML = ''; return; }
    if (!todasNotasCache) { res.innerHTML = '<div class="reimp-vazio">Ainda carregando as notas... tente de novo em alguns segundos.</div>'; return; }

    const termo = termoOrig.toUpperCase();
    const num4 = /^\d+$/.test(termoOrig) ? termoOrig.padStart(4, '0') : null;
    const todasQueBatem = todasNotasCache.filter(n => bate(n, termo, num4));
    const achadas = todasQueBatem.filter(semRetorno);
    const jaRetornaram = todasQueBatem.length - achadas.length;

    achadas.sort((a, b) => (b.numero || '').localeCompare(a.numero || ''));
    res.innerHTML = '';

    if (!achadas.length) {
      res.innerHTML = `<div class="reimp-vazio">Nenhuma nota sem retorno encontrada com "${termoOrig}"` +
        (jaRetornaram ? ` — mas existem ${jaRetornaram} nota(s) com esse termo que já deram entrada de retorno (essas não são mais reimpressas).` : '. Confere a digitação (nº da nota, lote ou nome da costureira).') +
        '</div>';
      return;
    }

    achadas.slice(0, 40).forEach(n => {
      const refsTxt = (n.refs_completa && n.refs_completa.length ? n.refs_completa : [n.ref]).filter(Boolean).join(' + ');
      const item = document.createElement('div');
      item.className = 'reimp-item';
      item.innerHTML = `
        <span class="num">#${n.numero}</span>
        <span class="cost">${n.costureira || '?'}</span>
        <span class="det">lote ${n.lote || '—'} · ref ${refsTxt || '—'} · ${resumoTamanhos(n)} · ${n.total_saida || 0}pç · ${formatDataBR(n.data_saida)}</span>
        ${n.impressa === false ? '<span class="tag-aguarda">aguardando impressão</span>' : ''}
        <span class="val">${formatBRL(n.valor_nota || 0)}</span>
        <button class="btn-imp-mini">🖨 imprimir</button>
      `;
      item.querySelector('button').addEventListener('click', () => abrirNotaParaImprimir(n));
      res.appendChild(item);
    });
    if (achadas.length > 40) {
      const mais = document.createElement('div');
      mais.className = 'reimp-vazio';
      mais.textContent = `Mostrando 40 de ${achadas.length} — digite o nº da nota ou o lote para achar uma específica.`;
      res.appendChild(mais);
    }
    if (jaRetornaram) {
      const info = document.createElement('div');
      info.className = 'reimp-vazio';
      info.textContent = `(${jaRetornaram} nota(s) com esse termo já deram entrada de retorno e não aparecem aqui.)`;
      res.appendChild(info);
    }
  }
  document.getElementById('btn-buscar-reimprimir').addEventListener('click', buscar);
  document.getElementById('busca-reimprimir').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); buscar(); }
  });

  // ---------- modal da nota (mesmo desenho da Designação) ----------
  function abrirNotaParaImprimir(n) {
    const qtds = {};
    TAMS.forEach(t => qtds[t] = 0);
    (n.itens || []).forEach(i => { qtds[i.tam] = (qtds[i.tam] || 0) + i.qtd; });
    const coresTxt = [...new Set((n.itens || []).map(i => i.cor))].join(', ');
    const refsTxt = (n.refs_completa && n.refs_completa.length ? n.refs_completa : [n.ref]).filter(Boolean).join(' + ') || '—';

    let modal = document.getElementById('imp-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'imp-modal';
      modal.className = 'imp-modal';
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div class="imp-caixa">
        <div class="imp-num">Nota #${n.numero}</div>
        <table>
          <tbody>
            <tr><th>RN</th><th>P</th><th>M</th><th>G</th><th>GG</th><th>TOTAL</th></tr>
            <tr class="destaque">
              <td class="tam-cel">${qtds.RN}</td><td class="tam-cel">${qtds.P}</td><td class="tam-cel">${qtds.M}</td>
              <td class="tam-cel">${qtds.G}</td><td class="tam-cel">${qtds.GG}</td><td class="tam-cel">${n.total_saida || 0}</td>
            </tr>
            <tr><td colspan="6" class="cores-linha">${coresTxt}</td></tr>
            <tr>
              <td class="esq"><b>${formatDataBR(n.data_saida)}</b></td>
              <td colspan="2" class="esq">Lote <b style="font-size:22px;letter-spacing:1px">${n.lote || '—'}</b></td>
              <td class="esq">Ref <b style="font-size:22px">${refsTxt}</b></td>
              <td colspan="2" class="esq">Preço <b>${formatBRL(n.preco_peca || 0)}</b></td>
            </tr>
            <tr>
              <td colspan="4" class="esq"><b style="font-size:22px;letter-spacing:0.5px">${n.costureira || '?'}</b></td>
              <td colspan="2" class="esq">Total <b style="font-size:14px">${formatBRL(n.valor_nota || 0)}</b></td>
            </tr>
            <tr><td colspan="6" class="rot-chegada">1ª CHEGADA — data ___/___/________</td></tr>
            <tr><th>RN</th><th>P</th><th>M</th><th>G</th><th>GG</th><th>TOTAL</th></tr>
            <tr class="row-vazio"><td></td><td></td><td></td><td></td><td></td><td></td></tr>
            <tr><td colspan="6" class="rot-chegada">2ª CHEGADA — data ___/___/________</td></tr>
            <tr><th>RN</th><th>P</th><th>M</th><th>G</th><th>GG</th><th>TOTAL</th></tr>
            <tr class="row-vazio"><td></td><td></td><td></td><td></td><td></td><td></td></tr>
          </tbody>
        </table>
        <div class="imp-botoes">
          <span id="imp-aviso" style="margin-right:auto;font-size:11px;color:#0a7a3d;font-family:-apple-system,Segoe UI,Roboto,sans-serif;align-self:center"></span>
          <button class="imp-btn cinza" id="imp-fechar">Fechar</button>
          <button class="imp-btn preto" id="imp-imprimir">🖨 Imprimir</button>
        </div>
      </div>
    `;
    modal.classList.add('visivel');

    document.getElementById('imp-fechar').addEventListener('click', () => modal.classList.remove('visivel'));
    document.getElementById('imp-imprimir').addEventListener('click', async () => {
      window.print();
      // Nota que estava "aguardando impressão" passa a impressa
      if (n.impressa === false) {
        try {
          await atualizarNota(n.numero, { impressa: true, impressa_em: firebase.firestore.FieldValue.serverTimestamp() });
          n.impressa = true;
          document.getElementById('imp-aviso').textContent = '✓ Nota marcada como impressa.';
          buscar();
        } catch (e) {
          console.error(e);
          toast('Imprimiu, mas não consegui marcar a nota como impressa: ' + e.message, 'err');
        }
      }
    });
  }
})();
