// Designação — notas "aguardando impressão".
//
// Este arquivo NÃO substitui nada do designacao.js: ele só se encaixa por cima dele
// (precisa ser carregado DEPOIS do designacao.js no designacao.html).
//
// O que faz:
//  1) Toda nota nova nasce marcada como "ainda não impressa" (campo impressa = false).
//  2) No modal da nota, clicar em "Imprimir" imprime e marca a nota como impressa.
//     Se a pessoa clicar em "Continuar" sem imprimir, a nota continua aguardando.
//  3) A tela de seleção da Designação mostra a faixa "Notas aguardando impressão",
//     com botões "imprimir" e "já imprimi" em cada nota.
//  4) A busca antiga "Reimprimir nota antiga" some daqui (foi para a tela Retorno).
(function () {
  'use strict';

  // ---------- esconde a busca antiga (ela agora fica na tela Retorno) ----------
  function ocultarBuscaAntiga() {
    const inp = document.getElementById('busca-reimprimir');
    const caixa = inp && inp.closest('.reimprimir-box');
    if (caixa) caixa.style.display = 'none';
    return caixa || null;
  }
  ocultarBuscaAntiga();

  // ---------- 1) toda nota nova nasce "aguardando impressão" ----------
  const salvarNotaOriginal = window.salvarNota;
  window.salvarNota = async function (nota) {
    nota.impressa = false;
    return salvarNotaOriginal.apply(this, arguments);
  };

  // ---------- 2) botão Imprimir do modal marca a nota como impressa ----------
  const mostrarModalNotaOriginal = window.mostrarModalNota;
  window.mostrarModalNota = function (numero) {
    mostrarModalNotaOriginal.apply(this, arguments);
    prepararBotaoImprimir(String(numero));
  };

  function prepararBotaoImprimir(numero) {
    const btn = document.querySelector('#caixa-nota .btn-imp');
    const botoes = document.querySelector('#caixa-nota .botoes');
    if (!btn || !botoes) return;
    btn.removeAttribute('onclick');

    const aviso = document.createElement('span');
    aviso.style.cssText = 'margin-right:auto;font-size:11px;color:#a15c00;font-family:-apple-system,Segoe UI,Roboto,sans-serif;align-self:center;max-width:280px;line-height:1.3';
    botoes.insertBefore(aviso, botoes.firstChild);

    // Descobre se essa nota ainda está aguardando impressão (1 leitura)
    let aguardando = false;
    const pronto = colNotas().doc(numero).get().then(doc => {
      if (doc.exists && doc.data().impressa === false) {
        aguardando = true;
        aviso.textContent = 'Se não imprimir agora, a nota fica aguardando impressão aqui na Designação.';
      }
    }).catch(e => console.warn('[impressão] não consegui ler a nota:', e));

    btn.addEventListener('click', async () => {
      window.print();
      await pronto;
      if (!aguardando) return;
      try {
        await atualizarNota(numero, {
          impressa: true,
          impressa_em: firebase.firestore.FieldValue.serverTimestamp()
        });
        aguardando = false;
        aviso.textContent = '✓ Nota marcada como impressa.';
        aviso.style.color = '#0a7a3d';
      } catch (e) {
        console.error(e);
        toast('Imprimiu, mas não consegui marcar a nota como impressa: ' + e.message, 'err');
      }
    });
  }

  // ---------- 3) faixa "Notas aguardando impressão" ----------
  function criarBox() {
    let box = document.getElementById('aguardando-impressao');
    if (box) return box;
    const antiga = ocultarBuscaAntiga();
    box = document.createElement('div');
    box.id = 'aguardando-impressao';
    box.className = 'reimprimir-box';   // reaproveita o visual da caixa antiga
    box.style.display = 'none';
    box.innerHTML =
      '<div class="notas-titulo" style="margin-bottom:0">🖨 Notas aguardando impressão <span id="aguardando-contador"></span></div>' +
      '<div class="resultado" id="lista-aguardando"></div>';
    const pai = antiga ? antiga.parentNode : document.getElementById('tela-selecao');
    pai.insertBefore(box, antiga || pai.firstChild);
    return box;
  }

  function resumoTamanhos(n) {
    const porTam = {};
    TAMS.forEach(t => porTam[t] = 0);
    (n.itens || []).forEach(i => { porTam[i.tam] = (porTam[i.tam] || 0) + i.qtd; });
    return TAMS.filter(t => porTam[t]).map(t => `${t}${porTam[t]}`).join(' ');
  }

  async function mostrarNotasAguardando() {
    const box = criarBox();
    const lista = document.getElementById('lista-aguardando');
    const cont = document.getElementById('aguardando-contador');
    try {
      const snap = await colNotas().where('impressa', '==', false).get();
      const notas = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      notas.sort((a, b) => (b.numero || '').localeCompare(a.numero || ''));
      if (!notas.length) { box.style.display = 'none'; return; }

      box.style.display = 'block';
      cont.textContent = `(${notas.length})`;
      lista.innerHTML = '';
      notas.forEach(n => {
        const refsTxt = (n.refs_completa && n.refs_completa.length ? n.refs_completa : [n.ref]).filter(Boolean).join(' + ');
        const item = document.createElement('div');
        item.className = 'nota-item';
        item.innerHTML = `
          <span class="num">#${n.numero}</span>
          <span class="cost">${n.costureira || '?'}</span>
          <span class="detalhes">lote ${n.lote || '—'} · ref ${refsTxt || '—'} · ${resumoTamanhos(n)} · ${n.total_saida || 0}pç · ${formatDataBR(n.data_saida)}</span>
          <span class="valor">${formatBRL(n.valor_nota || 0)}</span>
          <div class="acoes">
            <button class="btn-mini" data-acao="imprimir">🖨 imprimir</button>
            <button class="btn-mini" data-acao="ja-imprimi" title="Marca como impressa sem abrir a nota">✓ já imprimi</button>
          </div>
        `;
        item.querySelector('[data-acao="imprimir"]').addEventListener('click', () => reimprimirNota(n));
        item.querySelector('[data-acao="ja-imprimi"]').addEventListener('click', async () => {
          try {
            await atualizarNota(n.numero, { impressa: true, impressa_em: firebase.firestore.FieldValue.serverTimestamp() });
            toast(`Nota #${n.numero} marcada como impressa`, 'ok');
            await mostrarNotasAguardando();
          } catch (e) { toast('Erro: ' + e.message, 'err'); }
        });
        lista.appendChild(item);
      });
    } catch (e) {
      console.warn('[aguardando impressão]', e);
      box.style.display = 'none';
    }
  }

  // ---------- 4) a faixa aparece sempre que a lista de cortes é montada ----------
  const mostrarSelecaoOriginal = window.mostrarSelecao;
  window.mostrarSelecao = async function () {
    await mostrarSelecaoOriginal.apply(this, arguments);
    await mostrarNotasAguardando();
  };
})();
