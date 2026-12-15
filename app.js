/* ============================================================
   EL LABORATORIO DE LAS POTENCIAS – lógica de la aplicación
   Estructura (cada bloque es independiente y fácil de modificar):
     0. CONFIGURACIÓN         -> nº de ejercicios, puntos, niveles
     1. FRACCIONES            -> aritmética exacta (sin decimales)
     2. CÁLCULO DE SOLUCIONES -> valor, signo y justificación correctos
     3. GENERADOR             -> ejercicios aleatorios sin repeticiones
     4. CORRECCIÓN            -> comprobación automática de respuestas
     5. PUNTUACIÓN            -> puntos por ejercicio y nota final
     6. HISTORIAL             -> localStorage (intentos y mejor nota)
     7. PRUEBAS               -> node app.js --test   ó   index.html?test
     8. INTERFAZ              -> pantallas y eventos
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 0. CONFIGURACIÓN ---------- */
  var CONFIG = {
    // Ejercicios por partida: [nivel 1, nivel 2, nivel 3]
    exercisesPerLevel: [3, 4, 3],
    // Puntos en CENTÉSIMAS (así se evitan errores de decimales): 25 = 0,25
    points: { sign: 25, value: 50, just: 25 },
    // Valor absoluto máximo de una potencia (para poder resolverla sin calculadora)
    maxValue: 100,
    storageKey: 'laboratorioPotencias.v1',
    levelNames: { 1: 'Nivel 1 · Identificar el signo', 2: 'Nivel 2 · Calcular y justificar', 3: 'Nivel 3 · Exponentes negativos' }
  };

  // Justificaciones posibles (clave -> texto)
  var JUSTIFICATIONS = {
    pos: 'La base es positiva.',
    negEven: 'La base es negativa y el exponente es par.',
    negOdd: 'La base es negativa y el exponente es impar.',
    outer: 'El signo negativo está fuera de la potencia.',
    inverse: 'El exponente es negativo y debemos calcular el inverso.'
  };

  // Reglas que se recuerdan cuando se falla
  var RULES = {
    pos: 'Regla 1: una base positiva elevada a cualquier exponente entero da un resultado positivo.',
    negEven: 'Regla 2: una base negativa con exponente par da un resultado positivo.',
    negOdd: 'Regla 3: una base negativa con exponente impar da un resultado negativo.',
    outer: 'Regla 4: el signo negativo delante de una potencia no forma parte de la base; se calcula la potencia y después se cambia el signo.',
    inverse: 'Regla 5: un exponente negativo representa el inverso de la potencia con exponente positivo; el signo se decide con la base (negativa e impar → negativo).'
  };

  /* ---------- 1. FRACCIONES (enteros exactos) ---------- */
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = b; b = a % b; a = t; } return a; }
  function makeFrac(n, d) {
    if (d < 0) { n = -n; d = -d; }
    var g = gcd(n, d) || 1;
    return { n: n / g, d: d / g };
  }
  function fracEq(a, b) { return a.n === b.n && a.d === b.d; }
  function fracText(f) { return (f.d === 1 ? String(f.n) : f.n + '/' + f.d).replace('-', '\u2212'); }
  function fracHTML(f) {
    if (f.d === 1) return String(f.n).replace('-', '\u2212');
    var s = f.n < 0 ? '\u2212' : '';
    return s + '<span class="frac"><span>' + Math.abs(f.n) + '</span><span>' + f.d + '</span></span>';
  }

  /* ---------- 2. CÁLCULO DE SOLUCIONES ----------
     Un ejercicio es: { base, exp, outerNeg, level }
       base     entero no nulo (si es negativo se escribe entre paréntesis)
       exp      entero (puede ser negativo)
       outerNeg true si hay un signo "−" delante de toda la potencia
     Ejemplos: (-3)^2 -> {base:-3, exp:2, outerNeg:false}
               -3^2   -> {base:3,  exp:2, outerNeg:true}
               -(-3)^2-> {base:-3, exp:2, outerNeg:true}                     */
  var Solver = {
    value: function (ex) {
      var p = Math.pow(ex.base, Math.abs(ex.exp)); // entero exacto (valores pequeños)
      var f = ex.exp >= 0 ? makeFrac(p, 1) : makeFrac(1, p);
      return ex.outerNeg ? makeFrac(-f.n, f.d) : f;
    },
    sign: function (ex) { return Solver.value(ex).n > 0 ? '+' : '-'; },
    justification: function (ex) {
      if (ex.exp < 0) return 'inverse';
      if (ex.outerNeg) return 'outer';
      if (ex.base > 0) return 'pos';
      return ex.exp % 2 === 0 ? 'negEven' : 'negOdd';
    },
    // Justificaciones que se ofrecen: la opción del inverso solo aparece en el nivel 3
    optionsFor: function (ex) {
      var keys = ['pos', 'negEven', 'negOdd', 'outer'];
      if (ex.level === 3) keys.push('inverse');
      return keys;
    },
    key: function (ex) { return (ex.outerNeg ? '-' : '+') + '|' + ex.base + '|' + ex.exp; }
  };

  // Representación matemática (HTML) respetando paréntesis y signo
  function baseText(ex) { return ex.base < 0 ? '(\u2212' + Math.abs(ex.base) + ')' : String(ex.base); }
  function expHTML(ex, noOuter) {
    var e = ex.exp < 0 ? '\u2212' + Math.abs(ex.exp) : String(ex.exp);
    return '<span class="pw">' + (ex.outerNeg && !noOuter ? '\u2212' : '') + baseText(ex) + '<sup>' + e + '</sup></span>';
  }
  function exprPlain(ex) {
    return (ex.outerNeg ? '-' : '') + (ex.base < 0 ? '(' + ex.base + ')' : ex.base) + '^' + (ex.exp < 0 ? '(' + ex.exp + ')' : ex.exp);
  }

  // Explicación paso a paso (HTML)
  function explain(ex) {
    var v = Solver.value(ex), b = baseText(ex), ab = Math.abs(ex.exp), p = Math.pow(ex.base, ab);
    var pStr = p < 0 ? '(\u2212' + Math.abs(p) + ')' : String(p);
    if (ex.exp < 0) {
      return expHTML(ex) + ' = 1 / ' + b + '<sup>' + ab + '</sup> = 1 / ' + pStr + ' = ' + fracHTML(v);
    }
    var factors = [];
    for (var i = 0; i < ab; i++) factors.push(b);
    var prod = factors.join(' \u00b7 ');
    if (ex.outerNeg) {
      return expHTML(ex) + ' = \u2212( ' + prod + ' ) = \u2212( ' + p + ' ) = ' + fracHTML(v);
    }
    return expHTML(ex) + ' = ' + prod + ' = ' + fracHTML(v);
  }

  /* ---------- 3. GENERADOR ---------- */
  function rand(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
  function pick(arr) { return arr[rand(0, arr.length - 1)]; }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = rand(0, i), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Cada plantilla: tipo de expresión que se puede generar
  //   plain: 2^4   neg: (-3)^2   outer: -4^2   outerNeg: -(-3)^2
  var Generator = {
    one: function (level) {
      var type, base, exp;
      if (level === 3) {
        type = pick(['plain', 'neg']);
        base = rand(2, 4); exp = -rand(2, 3);
        if (type === 'neg') base = -base;
        return { base: base, exp: exp, outerNeg: false, level: 3 };
      }
      type = pick(['plain', 'neg', 'outer', 'outerNeg']);
      var maxBase = level === 1 ? 4 : 6, minExp = 2, maxExp = level === 1 ? 4 : 6;
      var absBase, minBase = level === 1 ? 2 : 1;
      // Solo potencias calculables a mano: |valor| <= MAX_VALUE (sin calculadora)
      do {
        absBase = rand(minBase, maxBase);
        exp = rand(minExp, maxExp);
      } while (Math.pow(absBase, exp) > CONFIG.maxValue || (absBase === 1 && type !== 'neg')); // 1^n sería trivial
      base = (type === 'neg' || type === 'outerNeg') ? -absBase : absBase;
      return { base: base, exp: exp, outerNeg: type === 'outer' || type === 'outerNeg', level: level };
    },
    // Partida completa. "avoid" = claves de ejercicios que se prefiere no repetir
    game: function (avoid) {
      var used = {}, list = [];
      CONFIG.exercisesPerLevel.forEach(function (count, i) {
        var made = 0, tries = 0;
        while (made < count) {
          var ex = Generator.one(i + 1), k = Solver.key(ex);
          tries++;
          if (used[k]) { if (tries < 500) continue; }
          else if (avoid && avoid[k] && tries < 150) continue;
          used[k] = true; list.push(ex); made++;
        }
      });
      // Orden aleatorio: cada partida presenta los 10 ejercicios en un orden distinto
      return shuffle(list);
    }
  };

  /* ---------- 4. CORRECCIÓN ---------- */
  // Lee "−8", "-8", "1/4" ... Devuelve null si el formato no es válido
  function parseAnswer(text) {
    var s = String(text).replace(/\u2212/g, '-').replace(/\s+/g, '');
    var m = /^(-?\d+)(?:\/(-?\d+))?$/.exec(s);
    if (!m) return null;
    var n = parseInt(m[1], 10), d = m[2] === undefined ? 1 : parseInt(m[2], 10);
    if (d === 0) return null;
    return { n: n, d: d, hasSlash: m[2] !== undefined };
  }

  var Checker = {
    // answer = { sign: '+'|'-', value: 'texto', just: clave }
    check: function (ex, answer) {
      var ok = { sign: false, value: false, just: false, valueIssue: null };
      ok.sign = answer.sign === Solver.sign(ex);
      ok.just = answer.just === Solver.justification(ex);
      var parsed = parseAnswer(answer.value);
      var sol = Solver.value(ex);
      if (!parsed) ok.valueIssue = 'format';
      else {
        var eq = fracEq(makeFrac(parsed.n, parsed.d), sol);
        // Debe escribirse simplificada y, si es entera, sin barra (8, no 16/2)
        var canonical = parsed.hasSlash ? (gcd(parsed.n, parsed.d) === 1 && Math.abs(parsed.d) !== 1) : true;
        if (eq && canonical) {
          ok.value = true;
          // 1/-8 es correcto, pero se recomienda escribir -1/8
          if (parsed.d < 0) ok.valueTip = fracText(sol);
        }
        else if (eq) ok.valueIssue = 'unsimplified';
      }
      return ok;
    }
  };

  /* ---------- 5. PUNTUACIÓN ---------- */
  var Scoring = {
    exercisePoints: function (res) {
      return (res.sign ? CONFIG.points.sign : 0) + (res.value ? CONFIG.points.value : 0) + (res.just ? CONFIG.points.just : 0);
    },
    // results = [{check:{sign,value,just}}...]
    summarize: function (results) {
      var s = { sign: 0, value: 0, just: 0, perfect: 0, totalCents: 0, total: results.length };
      results.forEach(function (r) {
        if (r.check.sign) s.sign++;
        if (r.check.value) s.value++;
        if (r.check.just) s.just++;
        if (r.check.sign && r.check.value && r.check.just) s.perfect++;
        s.totalCents += Scoring.exercisePoints(r.check);
      });
      // Nota sobre 10 = puntos totales (cada ejercicio vale 1 punto, 10 ejercicios)
      s.grade = s.totalCents / 100 * (10 / s.total);
      s.grade = Math.round(s.grade * 100) / 100;
      s.percent = Math.round(s.grade * 10);
      return s;
    },
    message: function (g) {
      if (g < 5) return '¡Sigue practicando! Necesitas repasar las reglas.';
      if (g < 7) return '¡Buen trabajo! Vas por buen camino.';
      if (g < 9) return '¡Muy bien! Dominas buena parte del contenido.';
      return '¡Excelente! Eres un auténtico experto en potencias.';
    },
    fmt: function (g) { return (Math.round(g * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ','); }
  };

  /* ---------- 6. HISTORIAL (localStorage) ---------- */
  var memoryStore = null; // respaldo si localStorage no está disponible
  var History = {
    _load: function () {
      var raw = null;
      try { raw = window.localStorage.getItem(CONFIG.storageKey); } catch (e) { raw = memoryStore; }
      try { var d = JSON.parse(raw); if (d && d.students) return d; } catch (e) { /* datos corruptos */ }
      return { lastName: '', students: {} };
    },
    _save: function (d) {
      var raw = JSON.stringify(d);
      try { window.localStorage.setItem(CONFIG.storageKey, raw); } catch (e) { memoryStore = raw; }
    },
    id: function (name) { return name.trim().replace(/\s+/g, ' ').toLowerCase(); },
    lastName: function () { return History._load().lastName; },
    attempts: function (name) {
      var s = History._load().students[History.id(name)];
      return s ? s.attempts : [];
    },
    best: function (name) {
      var a = History.attempts(name);
      return a.length ? Math.max.apply(null, a.map(function (x) { return x.grade; })) : null;
    },
    setName: function (name) {
      var d = History._load(), id = History.id(name);
      d.lastName = name.trim().replace(/\s+/g, ' ');
      if (!d.students[id]) d.students[id] = { name: d.lastName, attempts: [] };
      History._save(d);
    },
    add: function (name, attempt) {
      var d = History._load(), id = History.id(name);
      if (!d.students[id]) d.students[id] = { name: name, attempts: [] };
      d.students[id].attempts.push(attempt);
      History._save(d);
      return d.students[id].attempts.length;
    }
  };

  /* ---------- 7. PRUEBAS ---------- */
  function runTests() {
    var fails = [], count = 0;
    function eq(a, b, msg) { count++; if (a !== b) fails.push(msg + ' -> obtenido ' + a + ', esperado ' + b); }
    function ex(base, exp, outerNeg, level) { return { base: base, exp: exp, outerNeg: !!outerNeg, level: level || 2 }; }
    function v(e) { return fracText(Solver.value(e)).replace('\u2212', '-'); }

    // Valores exactos
    eq(v(ex(2, 4)), '16', '2^4'); eq(v(ex(-3, 2)), '9', '(-3)^2'); eq(v(ex(-2, 3)), '-8', '(-2)^3');
    eq(v(ex(4, 2, true)), '-16', '-4^2'); eq(v(ex(-3, 2, true)), '-9', '-(-3)^2');
    eq(v(ex(-4, 2)), '16', '(-4)^2'); eq(v(ex(-2, 5)), '-32', '(-2)^5'); eq(v(ex(5, 2, true)), '-25', '-5^2');
    eq(v(ex(-2, 4, true)), '-16', '-(-2)^4'); eq(v(ex(3, 3)), '27', '3^3'); eq(v(ex(-1, 7)), '-1', '(-1)^7');
    eq(v(ex(2, -2, false, 3)), '1/4', '2^(-2)'); eq(v(ex(3, -2, false, 3)), '1/9', '3^(-2)');
    eq(v(ex(-2, -2, false, 3)), '1/4', '(-2)^(-2)'); eq(v(ex(-2, -3, false, 3)), '-1/8', '(-2)^(-3)');
    eq(v(ex(-3, -3, false, 3)), '-1/27', '(-3)^(-3)');
    // Justificaciones
    eq(Solver.justification(ex(2, 4)), 'pos', 'just pos'); eq(Solver.justification(ex(-3, 2)), 'negEven', 'just par');
    eq(Solver.justification(ex(-2, 3)), 'negOdd', 'just impar'); eq(Solver.justification(ex(4, 2, true)), 'outer', 'just fuera');
    eq(Solver.justification(ex(-3, 2, true)), 'outer', 'just -(-3)^2'); eq(Solver.justification(ex(-2, -3)), 'inverse', 'just inverso');
    // Corrección
    var e1 = ex(-2, -3, false, 3);
    var c = Checker.check(e1, { sign: '-', value: '-1/8', just: 'inverse' });
    eq(c.sign && c.value && c.just, true, 'correcto completo');
    eq(Checker.check(e1, { sign: '-', value: '\u22121/8', just: 'inverse' }).value, true, 'signo unicode');
    eq(Checker.check(e1, { sign: '-', value: '1/-8', just: 'inverse' }).value, true, '1/-8 es válido');
    eq(Checker.check(e1, { sign: '-', value: '1/-8', just: 'inverse' }).valueTip, '-1/8'.replace('-', '\u2212'), 'consejo -1/8');
    eq(Checker.check(e1, { sign: '-', value: '-2/16', just: 'inverse' }).value, false, 'sin simplificar');
    eq(Checker.check(e1, { sign: '-', value: '-2/16', just: 'inverse' }).valueIssue, 'unsimplified', 'aviso simplificar');
    eq(Checker.check(e1, { sign: '-', value: 'abc', just: 'inverse' }).valueIssue, 'format', 'formato');
    eq(Checker.check(ex(2, 3), { sign: '+', value: '16/2', just: 'pos' }).value, false, '16/2 no es forma simple');
    eq(Checker.check(ex(2, 3), { sign: '+', value: '8', just: 'neg' }).just, false, 'just errónea');
    eq(Checker.check(ex(4, 2, true), { sign: '+', value: '16', just: 'pos' }).sign, false, 'signo erróneo -4^2');
    // Puntuación
    function mk(s, va, j) { return { check: { sign: s, value: va, just: j } }; }
    var all = []; for (var i = 0; i < 10; i++) all.push(mk(true, true, true));
    eq(Scoring.summarize(all).grade, 10, 'nota 10');
    var none = []; for (i = 0; i < 10; i++) none.push(mk(false, false, false));
    eq(Scoring.summarize(none).grade, 0, 'nota 0');
    var mix = []; for (i = 0; i < 10; i++) mix.push(mk(true, false, i < 4));
    var sm = Scoring.summarize(mix);
    eq(sm.grade, 3.5, 'nota mixta (10*0,25 + 4*0,25 = 3,5)'); eq(sm.sign, 10, 'aciertos signo'); eq(sm.just, 4, 'aciertos just');
    eq(Scoring.fmt(7.5), '7,5', 'formato 7,5'); eq(Scoring.fmt(10), '10', 'formato 10'); eq(Scoring.fmt(0), '0', 'formato 0');
    eq(/practicando/.test(Scoring.message(4.99)), true, 'mensaje <5');
    eq(/camino/.test(Scoring.message(5)), true, 'mensaje 5'); eq(/Muy bien/.test(Scoring.message(7)), true, 'mensaje 7');
    eq(/Excelente/.test(Scoring.message(9)), true, 'mensaje 9');
    // Generador: 500 partidas
    for (var g = 0; g < 500; g++) {
      var game = Generator.game(null), keys = {};
      eq(game.length, 10, 'partida de 10');
      game.forEach(function (e) {
        var k = Solver.key(e);
        eq(!!keys[k], false, 'repetido ' + k); keys[k] = true;
        eq(e.base !== 0 && Math.abs(e.base) <= 6, true, 'base válida');
        var val = Solver.value(e);
        eq(val.n !== 0, true, 'valor no nulo');
        eq(Math.max(Math.abs(val.n), val.d) <= CONFIG.maxValue, true, 'sin calculadora ' + Solver.key(e));
        eq(gcd(val.n, val.d), 1, 'fracción simplificada');
        eq((e.level === 3) === (e.exp < 0), true, 'exponente negativo solo en nivel 3');
        eq(Solver.optionsFor(e).indexOf(Solver.justification(e)) >= 0, true, 'justificación ofrecida');
        eq(Solver.sign(e) === '+', (Solver.value(e).n > 0), 'signo coherente');
        eq(Checker.check(e, { sign: Solver.sign(e), value: fracText(val), just: Solver.justification(e) }).value, true, 'solución propia aceptada');
      });
    }
    return { total: count, fails: fails };
  }

  // Entorno Node: exportar y lanzar pruebas
  if (typeof document === 'undefined') {
    var api = { runTests: runTests, Solver: Solver, Checker: Checker, Scoring: Scoring, Generator: Generator };
    if (typeof module !== 'undefined') module.exports = api;
    if (typeof process !== 'undefined' && process.argv.indexOf('--test') > -1) {
      var r = runTests();
      console.log(r.fails.length ? 'FALLOS:\n' + r.fails.slice(0, 20).join('\n') : 'Todas las pruebas correctas (' + r.total + ' comprobaciones).');
      process.exit(r.fails.length ? 1 : 0);
    }
    return;
  }

  /* ---------- 8. INTERFAZ ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var state = { name: '', exercises: [], index: 0, results: [], checked: false, lastKeys: null, lastRecord: null };

  var SCREENS = ['start', 'learn', 'game', 'results', 'review'];
  function show(name) {
    SCREENS.forEach(function (s) { $('screen-' + s).hidden = s !== name; });
    window.scrollTo(0, 0);
  }

  function updateTopbar() {
    var info = $('topbar-info');
    if (!state.name) { info.hidden = true; return; }
    info.hidden = false;
    $('chip-name').textContent = '👤 ' + state.name;
    var b = History.best(state.name);
    $('chip-best').textContent = b === null ? '–' : Scoring.fmt(b) + ' / 10';
  }

  function historyTable(name) {
    var a = History.attempts(name);
    if (!a.length) return '<p class="empty">Aún no hay intentos. ¡Empieza tu primer experimento!</p>';
    var best = Math.max.apply(null, a.map(function (x) { return x.grade; }));
    var rows = a.map(function (x, i) {
      return '<tr class="' + (x.grade === best ? 'best' : '') + '"><td>' + (i + 1) + '</td><td>' + esc(x.date) + '</td><td>' +
        Scoring.fmt(x.grade) + (x.grade === best ? ' 🏆' : '') + '</td><td>' + x.perfect + '/10</td></tr>';
    }).join('');
    return '<table><thead><tr><th>Intento</th><th>Fecha</th><th>Nota</th><th>Perfectos</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="hint-small">Intentos: ' + a.length + ' · Mejor nota: ' + Scoring.fmt(best) + ' / 10</p>';
  }

  /* --- Inicio --- */
  function refreshStartHistory() {
    var name = $('input-name').value;
    var box = $('start-history');
    if (name.trim() && History.attempts(name).length) {
      box.hidden = false;
      $('start-history-body').innerHTML = historyTable(name);
    } else box.hidden = true;
  }

  $('start-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('input-name').value.trim().replace(/\s+/g, ' ');
    // Se exige nombre y al menos un apellido (dos palabras)
    if (name.split(' ').length < 2 || name.length < 3) {
      $('start-error').hidden = false; $('input-name').focus(); return;
    }
    $('start-error').hidden = true;
    state.name = name;
    History.setName(name);
    updateTopbar();
    show('learn');
  });
  $('input-name').addEventListener('input', function () { $('start-error').hidden = true; refreshStartHistory(); });

  /* --- Recuerda --- */
  var LEARN = [
    { c: '#19c3d9', tag: 'REGLA 1', title: 'Potencia con base positiva', text: 'Una base positiva elevada a cualquier exponente entero tiene resultado positivo.',
      ex: '2<sup>4</sup> = 16', steps: '2 · 2 · 2 · 2 = <b>16</b> ✔ positivo' },
    { c: '#7b5cf0', tag: 'REGLA 2', title: 'Base negativa con exponente par', text: 'El resultado es positivo.',
      ex: '(−3)<sup>2</sup> = 9', steps: '(−3) · (−3) = <b>9</b><br>Los negativos se van emparejando: − · − = +' },
    { c: '#ff5c8a', tag: 'REGLA 3', title: 'Base negativa con exponente impar', text: 'El resultado es negativo.',
      ex: '(−2)<sup>3</sup> = −8', steps: '(−2) · (−2) · (−2) = 4 · (−2) = <b>−8</b><br>Sobra un negativo sin pareja.' },
    { c: '#ffb938', tag: 'REGLA 4', title: 'Signo negativo delante de una potencia', text: 'El signo negativo no forma parte de la base. Sin paréntesis, solo la base se eleva.',
      ex: '−3<sup>2</sup> = −9', steps: '−3<sup>2</sup> = −(3 · 3) = <b>−9</b><br>Compáralo con (−3)<sup>2</sup> = 9 ⚠' },
    { c: '#1fa65a', tag: 'REGLA 5', title: 'Exponente negativo', text: 'Representa el inverso de la potencia correspondiente.',
      ex: '2<sup>−3</sup> = 1/8', steps: '2<sup>−3</sup> = 1 / 2<sup>3</sup> = <b>1/8</b><br>Cuidado: el exponente negativo no hace negativo el resultado.' }
  ];
  $('rules').innerHTML = LEARN.map(function (r) {
    return '<button type="button" class="rule" style="--c:' + r.c + '"><span class="tag">' + r.tag + '</span><h3>' + r.title + '</h3><p>' + r.text +
      '</p><div class="ex pw">' + r.ex + '</div><span class="more">👆 Toca para ver el paso a paso</span><div class="steps pw">' + r.steps + '</div></button>';
  }).join('');
  $('rules').addEventListener('click', function (e) {
    var card = e.target.closest('.rule');
    if (card) card.classList.toggle('open');
  });
  $('btn-start-practice').addEventListener('click', startGame);

  /* --- Partida --- */
  function startGame() {
    state.exercises = Generator.game(state.lastKeys);
    state.lastKeys = {};
    state.exercises.forEach(function (e) { state.lastKeys[Solver.key(e)] = true; });
    state.index = 0; state.results = []; state.lastRecord = null;
    show('game');
    renderExercise();
  }

  function renderExercise() {
    var ex = state.exercises[state.index], n = state.exercises.length;
    state.checked = false;
    $('game-number').textContent = 'Ejercicio ' + (state.index + 1) + ' de ' + n;
    $('game-level').textContent = CONFIG.levelNames[ex.level];
    $('game-bar').style.width = (state.index / n * 100) + '%';
    $('game-progress').setAttribute('aria-valuenow', state.index);
    var expr = $('game-expr');
    expr.innerHTML = expHTML(ex);
    expr.setAttribute('aria-label', exprPlain(ex));
    expr.style.animation = 'none'; void expr.offsetWidth; expr.style.animation = '';

    Array.prototype.forEach.call(document.getElementsByName('sign'), function (r) { r.checked = false; r.disabled = false; });
    var input = $('input-value'); input.value = ''; input.disabled = false;
    $('value-help').textContent = ex.level === 3
      ? 'Escribe una fracción simplificada (a/b), por ejemplo 1/4 ó -1/8.'
      : 'Escribe un número entero (por ejemplo 16 ó -8).';
    // Justificaciones en orden aleatorio
    $('just-options').innerHTML = shuffle(Solver.optionsFor(ex)).map(function (k) {
      return '<label class="opt"><input type="radio" name="just" value="' + k + '"><span>' + JUSTIFICATIONS[k] + '</span></label>';
    }).join('');
    ['sign', 'value', 'just'].forEach(function (p) {
      $('part-' + p).className = 'part'; $('mark-' + p).textContent = '';
    });
    $('game-error').hidden = true; $('game-feedback').hidden = true;
    $('btn-check').hidden = false; $('btn-next').hidden = true;
  }

  function readAnswer() {
    var s = document.querySelector('input[name="sign"]:checked');
    var j = document.querySelector('input[name="just"]:checked');
    return { sign: s ? s.value : null, value: $('input-value').value.trim(), just: j ? j.value : null };
  }

  function mark(part, ok, okText, koText) {
    $('part-' + part).className = 'part ' + (ok ? 'ok' : 'ko');
    $('mark-' + part).textContent = ok ? '✔ ' + okText : '✘ ' + koText;
  }

  function checkCurrent() {
    if (state.checked) return;
    var ex = state.exercises[state.index], ans = readAnswer();
    if (!ans.sign || !ans.value || !ans.just) {
      var err = $('game-error'); err.hidden = false;
      err.classList.remove('shake'); void err.offsetWidth; err.classList.add('shake');
      return;
    }
    $('game-error').hidden = true;
    var res = Checker.check(ex, ans);
    state.checked = true;
    // Solo cuenta la primera corrección: se guarda y se bloquea el ejercicio
    state.results.push({ ex: ex, answer: ans, check: res, points: Scoring.exercisePoints(res) });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="sign"], input[name="just"]'), function (r) { r.disabled = true; });
    $('input-value').disabled = true;

    mark('sign', res.sign, 'Signo correcto', 'Signo incorrecto');
    mark('value', res.value, res.valueTip ? 'Valor correcto. Mejor escríbelo como ' + res.valueTip + ' (el signo va delante de la fracción)' : 'Valor correcto',
      res.valueIssue === 'unsimplified' ? 'Valor correcto pero sin simplificar (no puntúa)' :
      res.valueIssue === 'format' ? 'Formato no válido' : 'Valor incorrecto');
    mark('just', res.just, 'Justificación correcta', 'Justificación incorrecta');

    var fb = $('game-feedback'), all = res.sign && res.value && res.just;
    var pts = Scoring.fmt(Scoring.exercisePoints(res) / 100);
    var html;
    if (all) {
      html = '<h4>¡Excelente! Has razonado correctamente</h4><p>' + explain(ex) + '</p><p class="points">+' + pts + ' puntos</p>';
      fb.className = 'feedback good celebrate';
    } else {
      var failed = [];
      if (!res.sign) failed.push('A (signo)'); if (!res.value) failed.push('B (solución)'); if (!res.just) failed.push('C (justificación)');
      var hints = [];
      if (!res.sign) hints.push('Pista: ¿el signo negativo está dentro del paréntesis o fuera? ¿El exponente es par o impar?');
      if (!res.value) hints.push(res.valueIssue === 'unsimplified'
        ? 'Pista: tu valor es equivalente, pero debes escribirlo como fracción simplificada.'
        : res.valueIssue === 'format' ? 'Pista: escribe solo un número entero o una fracción como 1/4.'
        : ex.exp < 0 ? 'Pista: calcula primero la potencia con exponente positivo y después toma el inverso.'
        : 'Pista: multiplica la base por sí misma tantas veces como indique el exponente, respetando los signos.');
      html = '<h4>¡Casi! Revisa y aprende de este error</h4><p>Has fallado el apartado <b>' + failed.join(', ') + '</b>.</p><p>' +
        hints.join('</p><p>') + '</p><p>📘 <b>Recuerda:</b> ' + RULES[Solver.justification(ex)] + '</p><p class="points">+' + pts + ' puntos</p>' +
        '<p class="hint-small">La solución completa la verás al final en «Repasar mis errores».</p>';
      fb.className = 'feedback ' + (res.sign || res.value || res.just ? 'partial' : 'bad');
    }
    fb.innerHTML = html; fb.hidden = false;
    $('btn-check').hidden = true;
    var last = state.index === state.exercises.length - 1;
    $('btn-next').textContent = last ? 'VER RESULTADOS 🏁' : 'SIGUIENTE ➜';
    $('btn-next').hidden = false;
    $('game-bar').style.width = ((state.index + 1) / state.exercises.length * 100) + '%';
    fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  $('btn-check').addEventListener('click', checkCurrent);
  $('input-value').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); checkCurrent(); } });
  $('btn-next').addEventListener('click', function () {
    if (state.index < state.exercises.length - 1) { state.index++; renderExercise(); window.scrollTo(0, 0); }
    else finishGame();
  });

  /* --- Resultados --- */
  function finishGame() {
    var sum = Scoring.summarize(state.results);
    var d = new Date();
    var date = d.toLocaleDateString('es-ES') + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    History.add(state.name, { date: date, grade: sum.grade, sign: sum.sign, value: sum.value, just: sum.just, perfect: sum.perfect });
    state.lastRecord = sum;
    updateTopbar();
    renderResults(sum);
    show('results');
  }

  function renderResults(sum) {
    $('res-title').textContent = '¡ENHORABUENA, ' + state.name.toUpperCase() + '!';
    $('res-grade').textContent = Scoring.fmt(sum.grade);
    $('res-pct').textContent = sum.percent + '%';
    $('res-correct').textContent = sum.perfect + ' / ' + sum.total;
    $('res-best').textContent = Scoring.fmt(History.best(state.name));
    $('res-message').textContent = Scoring.message(sum.grade);
    var donut = $('res-donut'); donut.style.setProperty('--p', 0);
    var cats = [
      { n: '🔎 Signo', v: sum.sign, c: '#19c3d9', pts: sum.sign * CONFIG.points.sign / 100, max: sum.total * CONFIG.points.sign / 100 },
      { n: '🧮 Cálculo', v: sum.value, c: '#7b5cf0', pts: sum.value * CONFIG.points.value / 100, max: sum.total * CONFIG.points.value / 100 },
      { n: '💡 Justificación', v: sum.just, c: '#ff5c8a', pts: sum.just * CONFIG.points.just / 100, max: sum.total * CONFIG.points.just / 100 }
    ];
    $('res-cats').innerHTML = cats.map(function (c) {
      return '<div class="cat-row" style="--c:' + c.c + '"><span>' + c.n + '</span><div class="cat-track"><div class="cat-fill" data-w="' + (c.v / sum.total * 100) +
        '"></div></div><b>' + c.v + '/' + sum.total + '</b></div><p class="hint-small" style="margin:-.4rem 0 0">' + Scoring.fmt(c.pts) + ' de ' + Scoring.fmt(c.max) + ' puntos</p>';
    }).join('');
    $('res-history').innerHTML = historyTable(state.name);
    $('btn-review').hidden = false;
    // Animación de llenado
    setTimeout(function () {
      donut.style.setProperty('--p', sum.percent);
      Array.prototype.forEach.call(document.querySelectorAll('.cat-fill'), function (f) { f.style.width = f.getAttribute('data-w') + '%'; });
    }, 60);
  }

  $('btn-retry').addEventListener('click', startGame);
  $('btn-retry2').addEventListener('click', startGame);
  $('btn-back-results').addEventListener('click', function () { show('results'); });

  /* --- Repaso de errores --- */
  $('btn-review').addEventListener('click', function () {
    var wrong = state.results.filter(function (r) { return !(r.check.sign && r.check.value && r.check.just); });
    var list = $('review-list');
    if (!wrong.length) {
      list.innerHTML = '<p class="perfect">🌟 ¡No has cometido ningún error! Laboratorio impecable.</p>';
    } else {
      list.innerHTML = wrong.map(function (r) {
        var ex = r.ex, c = r.check, sol = Solver.value(ex);
        var tags = (c.sign ? '' : '<span>Signo</span>') + (c.value ? '' : '<span>Cálculo</span>') + (c.just ? '' : '<span>Justificación</span>');
        var given = '<b>Signo:</b> ' + (r.answer.sign === '+' ? 'Positivo (+)' : 'Negativo (−)') + ' · <b>Valor:</b> ' + esc(r.answer.value) +
          ' · <b>Justificación:</b> ' + JUSTIFICATIONS[r.answer.just];
        return '<div class="card rev"><div class="expr">' + expHTML(ex) + '</div><div class="tags">' + tags + '</div>' +
          '<p>✏️ <b>Tu respuesta</b><br>' + given + '</p>' +
          '<div class="sol"><p>✅ <b>Solución correcta</b><br><b>Signo:</b> ' + (Solver.sign(ex) === '+' ? 'Positivo (+)' : 'Negativo (−)') +
          ' · <b>Valor:</b> ' + fracHTML(sol) + ' · <b>Justificación:</b> ' + JUSTIFICATIONS[Solver.justification(ex)] + '</p>' +
          '<p class="pw">' + explain(ex) + '</p><p>📘 ' + RULES[Solver.justification(ex)] + '</p></div></div>';
      }).join('');
    }
    show('review');
  });

  /* --- Arranque --- */
  var last = History.lastName();
  if (last) { $('input-name').value = last; refreshStartHistory(); }
  if (/[?&]test\b/.test(window.location.search)) {
    var t = runTests();
    console[t.fails.length ? 'error' : 'log'](t.fails.length ? t.fails : 'Todas las pruebas correctas (' + t.total + ').');
  }
})();
