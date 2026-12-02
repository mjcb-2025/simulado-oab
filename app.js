/* Simulado OAB — lógica. Sem servidor: tudo fica no aparelho (localStorage). */
(function () {
  'use strict';
  var D = window.DADOS, app = document.getElementById('app');
  if (!D) { app.innerHTML = '<p class="carregando">Não foi possível carregar as questões. Confira a internet e abra de novo.</p>'; return; }

  var Q = {}, MAT = {};
  D.questoes.forEach(function (q) { Q[q.id] = q; });
  D.materias.forEach(function (m) { MAT[m.id] = m; });
  var LETRAS = 'ABCD', CHAVE = 'simulado-oab-v1', PROVA = new Date(2027, 4, 9), CINCO_HORAS = 5 * 3600 * 1000;

  // ---------- estado salvo ----------
  var S = { fs: 20, hist: {}, sessao: null, ultimo: null, provas: [], cards: {} };
  try { var salvo = JSON.parse(localStorage.getItem(CHAVE) || '{}'); for (var k in salvo) S[k] = salvo[k]; } catch (e) {}
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(S)); } catch (e) {} }
  function letra() { document.documentElement.style.fontSize = S.fs + 'px'; }
  letra();

  var tela = { nome: 'inicio' }, relogio = null, aviso = null;

  // ---------- utilidades ----------
  function embaralhar(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function vistas(id) { return (S.hist[id] || {}).n || 0; }
  // sorteia k questões dando preferência às menos vistas
  function sortear(lista, k) {
    return embaralhar(lista).sort(function (a, b) { return vistas(a.id) - vistas(b.id); }).slice(0, k);
  }
  function daMateria(m) { return D.questoes.filter(function (q) { return q.m === m && q.g >= 0; }); }
  function acertou(q, r) { return q.g < 0 || r === q.g; }
  function tempo(ms) {
    var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }
  function pct(c, n) { return n ? Math.round(100 * c / n) : 0; }
  function registrar(id, ok) {
    var h = S.hist[id] || { n: 0, c: 0 };
    h.n++; if (ok) h.c++; h.u = ok ? 1 : 0; S.hist[id] = h;
  }
  function errosAtuais() { return Object.keys(S.hist).filter(function (id) { return S.hist[id].u === 0 && Q[id]; }); }

  // ---------- montar sessões ----------
  function nova(tipo, titulo, ids, imediato, comRelogio) {
    S.sessao = { tipo: tipo, titulo: titulo, ids: ids, resp: {}, i: 0, imediato: imediato, resto: comRelogio || null };
    salvar(); ir('questao');
  }
  function simuladoCompleto() {
    var ids = [];
    D.materias.forEach(function (m) { sortear(daMateria(m.id), m.peso).forEach(function (q) { ids.push(q.id); }); });
    nova('completo', 'Simulado completo', ids, false, CINCO_HORAS);
  }
  function provaReal(x) {
    var ids = D.questoes.filter(function (q) { return q.x === x; }).sort(function (a, b) { return a.n - b.n; }).map(function (q) { return q.id; });
    nova('real', x + 'º Exame', ids, false, CINCO_HORAS);
  }
  function simuladoRapido() {
    var ids = D.materias.map(function (m) { return sortear(daMateria(m.id), 1)[0].id; });
    nova('rapido', 'Simulado rápido', ids, true, null);
  }
  function treino(m, k) {
    var lista = daMateria(m);
    nova('treino', MAT[m].nome, sortear(lista, k || lista.length).map(function (q) { return q.id; }), true, null);
  }
  function revisarErros() { nova('erros', 'Revisão de erros', embaralhar(errosAtuais()).slice(0, 30), true, null); }

  // ---------- relógio ----------
  function pararRelogio() { if (relogio) { clearInterval(relogio); relogio = null; } }
  function ligarRelogio() {
    pararRelogio();
    var s = S.sessao; if (!s || !s.resto) return;
    var antes = Date.now();
    relogio = setInterval(function () {
      var agora = Date.now(), passou = agora - antes; antes = agora;
      if (passou > 5000) passou = 1000;          // aparelho dormiu: esse tempo não conta
      s.resto -= passou;
      var el = document.getElementById('relogio');
      if (el) { el.textContent = tempo(s.resto); el.className = 'relogio' + (s.resto < 15 * 60000 ? ' pouco' : ''); }
      if (s.resto <= 0) { pararRelogio(); entregar(true); }
    }, 1000);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) salvar(); });
  window.addEventListener('pagehide', salvar);

  // ---------- entrega e resultado ----------
  function entregar(porTempo) {
    var s = S.sessao; if (!s) return;
    pararRelogio();
    var acertos = 0, porMat = {};
    s.ids.forEach(function (id, i) {
      var q = Q[id], r = s.resp[i], ok = r !== undefined ? acertou(q, r) : q.g < 0;
      if (!s.imediato && (r !== undefined)) registrar(id, ok);
      if (ok) acertos++;
      var pm = porMat[q.m] || (porMat[q.m] = [0, 0]); pm[1]++; if (ok) pm[0]++;
    });
    S.ultimo = { tipo: s.tipo, titulo: s.titulo, ids: s.ids, resp: s.resp, acertos: acertos, porMat: porMat, porTempo: !!porTempo, data: Date.now() };
    if (s.tipo === 'completo' || s.tipo === 'real' || s.tipo === 'rapido') {
      S.provas.unshift({ titulo: s.titulo, data: Date.now(), acertos: acertos, total: s.ids.length });
      S.provas = S.provas.slice(0, 40);
    }
    S.sessao = null; aviso = null; salvar(); ir('resultado');
  }

  // ---------- telas ----------
  function topo(titulo, extra) {
    return '<header class="topo"><button data-ac="inicio" aria-label="Voltar ao início">Início</button><h1>' + titulo + '</h1>' + (extra || '') +
      '<button data-ac="menor" aria-label="Diminuir a letra">A−</button><button data-ac="maior" aria-label="Aumentar a letra">A+</button></header>';
  }
  function item(ac, titulo, sub, extra, classe) {
    return '<button class="item ' + (classe || '') + '" data-ac="' + ac + '"' + (extra || '') + '><b>' + titulo + '</b><span>' + sub + '</span></button>';
  }

  var telas = {};

  telas.inicio = function () {
    var dias = Math.ceil((PROVA - new Date()) / 86400000), s = S.sessao, erros = errosAtuais().length;
    var h = '<div class="tela"><div class="contagem" style="padding-top:calc(env(safe-area-inset-top) + 1.3rem)">';
    h += dias > 0 ? '<div class="dias">' + dias + ' dias</div><p>até a prova da 1ª fase, em 9 de maio de 2027.</p>'
      : '<div class="dias">Simulado OAB</div><p>Treino para a 1ª fase do Exame de Ordem.</p>';
    h += '</div><nav class="menu">';
    if (s) {
      var feitas = Object.keys(s.resp).length;
      h += item('continuar', 'Continuar: ' + s.titulo, feitas + ' de ' + s.ids.length + ' respondidas' + (s.resto ? ', restam ' + tempo(s.resto) : ''), '', 'retomar');
    }
    h += item('rapido', 'Simulado rápido', '20 questões, uma de cada matéria, com a explicação logo depois de responder');
    h += item('completo', 'Simulado completo', '80 questões em 5 horas, como no dia da prova');
    h += item('tela', 'Treinar uma matéria', 'Escolha a matéria e a quantidade de questões', ' data-t="materias"');
    h += item('tela', 'Provas anteriores da FGV', '45º, 46º e 47º Exames, com o gabarito oficial', ' data-t="reais"');
    h += item(erros ? 'erros' : 'nada', 'Refazer o que errei', erros ? erros + (erros === 1 ? ' questão espera' : ' questões esperam') + ' nova tentativa' : 'Nenhum erro pendente no momento');
    h += item('tela', 'Cards de memorização', D.cards.length + ' perguntas curtas para decorar prazos, artigos e súmulas', ' data-t="cardsMat"');
    h += item('tela', 'Meu desempenho', 'Acertos por matéria e simulados já feitos', ' data-t="desempenho"');
    return h + '<p class="nota">Seu progresso fica guardado neste celular. O tamanho da letra muda nos botões A− e A+ no alto de cada tela.</p></nav></div>';
  };

  telas.materias = function () {
    var h = '<div class="tela">' + topo('Treinar uma matéria') + '<div class="corpo"><div class="lista">';
    D.materias.forEach(function (m) {
      var lista = daMateria(m.id), c = 0, n = 0;
      lista.forEach(function (q) { var x = S.hist[q.id]; if (x) { n += x.n; c += x.c; } });
      h += item('tela', m.nome, lista.length + ' questões' + (n ? ', ' + pct(c, n) + '% de acerto até agora' : '') + ', cerca de ' + m.peso + ' na prova', ' data-t="quantas" data-m="' + m.id + '"');
    });
    return h + '</div></div></div>';
  };

  telas.quantas = function () {
    var m = +tela.m, total = daMateria(m).length;
    var h = '<div class="tela">' + topo(MAT[m].nome) + '<div class="corpo"><p class="enunciado">Quantas questões você quer fazer agora?</p><div class="lista">';
    [10, 20].forEach(function (k) { if (k < total) h += item('treino', k + ' questões', 'Cerca de ' + (k * 2) + ' minutos', ' data-m="' + m + '" data-k="' + k + '"'); });
    h += item('treino', 'Todas as ' + total, 'A explicação aparece depois de cada resposta', ' data-m="' + m + '" data-k="0"');
    return h + '</div><p class="nota">As questões que você ainda não viu aparecem primeiro.</p></div></div>';
  };

  telas.reais = function () {
    var h = '<div class="tela">' + topo('Provas anteriores') + '<div class="corpo"><div class="lista">';
    [47, 46, 45].forEach(function (x) { h += item('real', x + 'º Exame de Ordem', '80 questões na ordem original, 5 horas de prova', ' data-x="' + x + '"'); });
    return h + '</div><p class="nota">A questão 47 do 47º Exame foi anulada pela banca: ela aparece na prova e vale ponto para todos.</p></div></div>';
  };

  function alternativas(q, r, revelar) {
    var h = '<div class="alts">';
    q.a.forEach(function (txt, k) {
      var c = '';
      if (revelar) { if (k === q.g) c = ' certa'; else if (k === r) c = ' errada'; }
      else if (k === r) c = ' marcada';
      h += '<button class="alt' + c + '" data-ac="marcar" data-k="' + k + '"' + (revelar ? ' disabled' : '') + '><span class="bolha">' + LETRAS[k] + '</span><span>' + txt + '</span></button>';
    });
    return h + '</div>';
  }
  function explicacao(q, r) {
    var h = '';
    if (q.g < 0) h += '<p class="veredito ok">Questão anulada: o ponto é seu.</p>';
    else if (r === undefined) h += '<p class="veredito nao">Você deixou em branco. A resposta certa é a ' + LETRAS[q.g] + '.</p>';
    else if (r === q.g) h += '<p class="veredito ok">Você acertou.</p>';
    else h += '<p class="veredito nao">Você marcou ' + LETRAS[r] + '. A resposta certa é a ' + LETRAS[q.g] + '.</p>';
    return h + '<div class="comentario"><h3>Por quê</h3>' + q.c + '</div>';
  }

  telas.questao = function () {
    var s = S.sessao; if (!s) return telas.inicio();
    var q = Q[s.ids[s.i]], r = s.resp[s.i], respondida = r !== undefined, revelar = s.imediato && respondida, ultima = s.i === s.ids.length - 1;
    var h = '<div class="tela">' + topo(s.resto ? '<span class="relogio" id="relogio">' + tempo(s.resto) + '</span>' : s.titulo) + '<main class="corpo">';
    h += '<div class="cabeca"><span>Questão ' + (s.i + 1) + ' de ' + s.ids.length + '</span><span>' + MAT[q.m].nome + '</span></div>';
    h += '<div class="enunciado">' + q.e + '</div>' + alternativas(q, r, revelar);
    if (revelar) h += explicacao(q, r);
    if (q.o) h += '<p class="nota">' + q.o + '</p>';
    h += '</main><footer class="rodape">';
    if (s.imediato) {
      h += '<button class="btn" data-ac="mapa">Ver todas</button>';
      h += ultima ? '<button class="btn cheio" data-ac="pedirEntrega"' + (respondida ? '' : ' disabled') + '>Ver resultado</button>'
        : '<button class="btn cheio" data-ac="proxima"' + (respondida ? '' : ' disabled') + '>Próxima</button>';
    } else {
      h += '<button class="btn" data-ac="anterior"' + (s.i ? '' : ' disabled') + '>Anterior</button><button class="btn" data-ac="mapa">Ver todas</button>';
      h += ultima ? '<button class="btn cheio" data-ac="pedirEntrega">Entregar</button>' : '<button class="btn cheio" data-ac="proxima">Próxima</button>';
    }
    return h + '</footer></div>';
  };

  telas.resultado = function () {
    var u = S.ultimo; if (!u) return telas.inicio();
    var total = u.ids.length, h = '<div class="tela">' + topo('Resultado') + '<div class="corpo"><div class="placar">';
    h += '<div class="num">' + u.acertos + '</div><div class="de">acertos em ' + total + ' questões (' + pct(u.acertos, total) + '%)</div>';
    if (total === 80) {
      h += u.acertos >= 40 ? '<div class="situacao ok">Aprovado: a 1ª fase exige 40 acertos.</div>'
        : '<div class="situacao nao">Faltaram ' + (40 - u.acertos) + ' acertos para os 40 exigidos.</div>';
    } else h += '<div class="situacao ' + (u.acertos * 2 >= total ? 'ok' : 'nao') + '">' + (u.acertos * 2 >= total ? 'Acima da metade, que é a nota de corte da prova.' : 'Abaixo da metade, que é a nota de corte da prova.') + '</div>';
    if (u.porTempo) h += '<p class="nota">O tempo de prova acabou e o simulado foi entregue como estava.</p>';
    h += '</div>';
    var ms = Object.keys(u.porMat);
    if (ms.length > 1) {
      h += '<h2 class="secao">Por matéria</h2><div class="linhas">';
      ms.forEach(function (m) { var p = u.porMat[m]; h += linha(MAT[m].nome, p[0], p[1]); });
      h += '</div>';
    }
    h += '<div class="acoes"><button class="btn cheio" data-ac="correcao" data-so="0">Ver a correção comentada</button>';
    if (u.acertos < total) h += '<button class="btn" data-ac="correcao" data-so="1">Ver só as que errei</button>';
    return h + '<button class="btn" data-ac="inicio">Voltar ao início</button></div></div></div>';
  };
  function linha(nome, c, n) {
    var p = pct(c, n);
    return '<div class="linha"><span>' + nome + '</span><span class="valor">' + c + ' de ' + n + '</span><div class="barra"><i class="' + (p < 50 ? 'baixo' : p >= 70 ? 'alto' : '') + '" style="width:' + p + '%"></i></div></div>';
  }

  telas.correcao = function () {
    var u = S.ultimo, lista = tela.lista, pos = tela.pos, i = lista[pos], q = Q[u.ids[i]], r = u.resp[i];
    var h = '<div class="tela">' + topo('Correção') + '<main class="corpo"><div class="cabeca"><span>Questão ' + (i + 1) + ' de ' + u.ids.length + '</span><span>' + MAT[q.m].nome + '</span></div>';
    h += '<div class="enunciado">' + q.e + '</div>' + alternativas(q, r, true) + explicacao(q, r);
    if (q.o) h += '<p class="nota">' + q.o + '</p>';
    h += '</main><footer class="rodape"><button class="btn" data-ac="corAnt"' + (pos ? '' : ' disabled') + '>Anterior</button><button class="btn" data-ac="tela" data-t="resultado">Resultado</button>';
    return h + '<button class="btn cheio" data-ac="corProx"' + (pos < lista.length - 1 ? '' : ' disabled') + '>Próxima</button></footer></div>';
  };

  telas.cardsMat = function () {
    var h = '<div class="tela">' + topo('Cards de memorização') + '<div class="corpo"><div class="lista">';
    D.materias.forEach(function (m) {
      var n = 0, sei = 0;
      D.cards.forEach(function (c, i) { if (c.m === m.id) { n++; if (S.cards[i]) sei++; } });
      h += item('cards', m.nome, n + ' cards, ' + sei + ' já sabidos', ' data-m="' + m.id + '"');
    });
    return h + '</div></div></div>';
  };
  telas.card = function () {
    var f = tela.fila;
    if (!f.length) return '<div class="tela">' + topo(MAT[tela.m].nome) + '<div class="corpo"><div class="placar"><div class="num">' + tela.total + '</div><div class="de">cards revistos nesta rodada</div><div class="situacao ok">Rodada concluída.</div></div><div class="acoes"><button class="btn cheio" data-ac="cards" data-m="' + tela.m + '">Fazer outra rodada</button><button class="btn" data-ac="tela" data-t="cardsMat">Escolher outra matéria</button></div></div></div>';
    var c = D.cards[f[0]];
    var h = '<div class="tela">' + topo(MAT[tela.m].nome) + '<main class="corpo"><div class="cabeca"><span>Faltam ' + f.length + '</span><span>Card de memorização</span></div>';
    h += '<div class="cartao"><div>' + c.p + '</div>' + (tela.virado ? '<div class="resposta">' + c.r + '</div>' : '') + '</div></main><footer class="rodape">';
    h += tela.virado ? '<button class="btn perigo" data-ac="naoSabia">Não sabia</button><button class="btn cheio" data-ac="sabia">Sabia</button>'
      : '<button class="btn cheio" data-ac="virar">Ver a resposta</button>';
    return h + '</footer></div>';
  };

  telas.desempenho = function () {
    var h = '<div class="tela">' + topo('Meu desempenho') + '<div class="corpo">', tc = 0, tn = 0, linhas = '';
    D.materias.forEach(function (m) {
      var c = 0, n = 0;
      D.questoes.forEach(function (q) { var x = S.hist[q.id]; if (x && q.m === m.id) { n += x.n; c += x.c; } });
      tc += c; tn += n;
      if (n) linhas += linha(m.nome, c, n);
    });
    if (!tn) h += '<p class="enunciado">Você ainda não respondeu nenhuma questão. Comece pelo simulado rápido: são 20 questões, com a explicação depois de cada uma.</p><div class="acoes"><button class="btn cheio" data-ac="rapido">Começar o simulado rápido</button></div>';
    else {
      h += '<div class="placar"><div class="num">' + pct(tc, tn) + '%</div><div class="de">de acerto em ' + tn + ' respostas</div></div>';
      h += '<h2 class="secao">Por matéria</h2><div class="linhas">' + linhas + '</div>';
      if (S.provas.length) {
        h += '<h2 class="secao">Simulados feitos</h2><div class="linhas">';
        S.provas.forEach(function (p) { var d = new Date(p.data); h += linha(p.titulo + ', ' + d.getDate() + '/' + (d.getMonth() + 1), p.acertos, p.total); });
        h += '</div>';
      }
      h += '<div class="acoes"><button class="btn perigo" data-ac="pedirApagar">Apagar meu progresso</button></div>';
    }
    return h + '</div></div>';
  };

  // ---------- avisos (confirmação dentro da página) ----------
  function mostrarAviso() {
    if (!aviso) return '';
    return '<div class="veu" data-ac="fecharAviso"><div class="aviso" role="dialog" aria-modal="true"><h2>' + aviso.titulo + '</h2>' + aviso.corpo + '</div></div>';
  }
  function avisoMapa() {
    var s = S.sessao, h = '<p>Toque no número para ir até a questão.' + (s.imediato ? '' : ' As preenchidas já têm resposta.') + '</p><div class="mapa">';
    s.ids.forEach(function (id, i) {
      var r = s.resp[i], c = '';
      if (r !== undefined) c = s.imediato ? (acertou(Q[id], r) ? ' ok' : ' nao') : ' feita';
      h += '<button class="' + c + (i === s.i ? ' atual' : '') + '" data-ac="pular" data-i="' + i + '">' + (i + 1) + '</button>';
    });
    h += '</div><div class="acoes"><button class="btn cheio" data-ac="fecharAviso" data-f="1">Voltar à questão</button><button class="btn perigo" data-ac="pedirEntrega">' + (s.imediato ? 'Encerrar e ver o resultado' : 'Entregar a prova') + '</button></div>';
    return { titulo: 'Todas as questões', corpo: h };
  }

  // ---------- navegação ----------
  function ir(nome, extra) {
    tela = extra || {}; tela.nome = nome; aviso = null; desenhar(true);
  }
  function desenhar(subir) {
    app.innerHTML = (telas[tela.nome] || telas.inicio)() + mostrarAviso();
    if (subir) window.scrollTo(0, 0);
    if (tela.nome === 'questao' && S.sessao) ligarRelogio(); else pararRelogio();
  }

  var acoes = {
    inicio: function () { salvar(); ir('inicio'); },
    tela: function (d) { ir(d.t, { m: d.m }); },
    nada: function () {},
    menor: function () { S.fs = Math.max(16, S.fs - 2); letra(); salvar(); },
    maior: function () { S.fs = Math.min(28, S.fs + 2); letra(); salvar(); },
    continuar: function () { ir('questao'); },
    rapido: function () { trocar(simuladoRapido); },
    completo: function () { trocar(simuladoCompleto); },
    real: function (d) { trocar(function () { provaReal(+d.x); }); },
    treino: function (d) { trocar(function () { treino(+d.m, +d.k); }); },
    erros: function () { trocar(revisarErros); },
    marcar: function (d) {
      var s = S.sessao, k = +d.k; if (!s) return;
      if (s.imediato) { if (s.resp[s.i] !== undefined) return; s.resp[s.i] = k; registrar(s.ids[s.i], acertou(Q[s.ids[s.i]], k)); }
      else if (s.resp[s.i] === k) delete s.resp[s.i]; else s.resp[s.i] = k;
      salvar(); desenhar(false);
      if (s.imediato) { var v = document.querySelector('.veredito'); if (v && v.scrollIntoView) v.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    },
    proxima: function () { var s = S.sessao; if (s.i < s.ids.length - 1) s.i++; salvar(); desenhar(true); },
    anterior: function () { var s = S.sessao; if (s.i) s.i--; salvar(); desenhar(true); },
    pular: function (d) { S.sessao.i = +d.i; aviso = null; salvar(); desenhar(true); },
    mapa: function () { aviso = avisoMapa(); desenhar(false); },
    fecharAviso: function (d, alvo, ev) { if (d.f || ev.target === alvo) { aviso = null; desenhar(false); } },
    pedirEntrega: function () {
      var s = S.sessao, branco = s.ids.length - Object.keys(s.resp).length;
      if (!branco) return entregar(false);
      aviso = { titulo: s.imediato ? 'Encerrar agora?' : 'Entregar a prova?', corpo: '<p>' + (branco === 1 ? 'Falta 1 questão' : 'Faltam ' + branco + ' questões') + ' sem resposta. ' + 'Questão sem resposta conta como erro.' + '</p><div class="acoes"><button class="btn cheio" data-ac="fecharAviso" data-f="1">Continuar respondendo</button><button class="btn perigo" data-ac="entregar">' + (s.imediato ? 'Encerrar e ver o resultado' : 'Entregar assim mesmo') + '</button></div>' };
      desenhar(false);
    },
    entregar: function () { entregar(false); },
    correcao: function (d) {
      var u = S.ultimo, lista = [];
      u.ids.forEach(function (id, i) { var r = u.resp[i], ok = r !== undefined ? acertou(Q[id], r) : Q[id].g < 0; if (d.so !== '1' || !ok) lista.push(i); });
      ir('correcao', { lista: lista, pos: 0 });
    },
    corAnt: function () { tela.pos--; desenhar(true); },
    corProx: function () { tela.pos++; desenhar(true); },
    cards: function (d) {
      var m = +d.m, nao = [], sim = [];
      D.cards.forEach(function (c, i) { if (c.m === m) (S.cards[i] ? sim : nao).push(i); });
      var fila = embaralhar(nao).concat(embaralhar(sim)).slice(0, 20);
      ir('card', { m: m, fila: fila, total: fila.length, virado: false });
    },
    virar: function () { tela.virado = true; desenhar(false); },
    sabia: function () { S.cards[tela.fila.shift()] = 1; tela.virado = false; salvar(); desenhar(true); },
    naoSabia: function () { var i = tela.fila.shift(); delete S.cards[i]; tela.fila.push(i); tela.virado = false; salvar(); desenhar(true); },
    pedirApagar: function () {
      aviso = { titulo: 'Apagar todo o progresso?', corpo: '<p>Os acertos, os erros pendentes, os simulados feitos e os cards sabidos serão apagados deste celular. Não dá para desfazer.</p><div class="acoes"><button class="btn cheio" data-ac="fecharAviso" data-f="1">Manter meu progresso</button><button class="btn perigo cheio" data-ac="apagar">Apagar tudo</button></div>' };
      desenhar(false);
    },
    apagar: function () { var fs = S.fs; S = { fs: fs, hist: {}, sessao: null, ultimo: null, provas: [], cards: {} }; salvar(); ir('inicio'); },
    trocarSim: function () { var f = pendente; pendente = null; S.sessao = null; aviso = null; f(); }
  };
  // começar algo novo com um simulado em andamento pede confirmação
  var pendente = null;
  function trocar(f) {
    var s = S.sessao;
    if (!s || !Object.keys(s.resp).length) return f();
    pendente = f;
    aviso = { titulo: 'Há um simulado em andamento', corpo: '<p>“' + s.titulo + '” está com ' + Object.keys(s.resp).length + ' de ' + s.ids.length + ' questões respondidas. Se começar outro, esse será descartado.</p><div class="acoes"><button class="btn cheio" data-ac="continuar">Continuar o que já comecei</button><button class="btn perigo" data-ac="trocarSim">Descartar e começar outro</button></div>' };
    desenhar(false);
  }

  document.addEventListener('click', function (ev) {
    var alvo = ev.target.closest ? ev.target.closest('[data-ac]') : null;
    if (!alvo || alvo.disabled) return;
    var f = acoes[alvo.dataset.ac];
    if (f) f(alvo.dataset, alvo, ev);
  });

  desenhar(true);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
