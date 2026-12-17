// Escolha de língua. Na primeira visita a uma página em inglês (a raiz ou o guia), leva para a mesma página
// na língua do navegador; depois que a pessoa escolhe no seletor, a escolha vale.
(function () {
  var KEY = 'pocket-circus-lang';
  var PATHS = { 'pt-BR': 'pt-br/', es: 'es/', ru: 'ru/' };
  var html = document.documentElement;
  var here = html.getAttribute('data-lang');
  // data-root: caminho até a raiz do site; data-page: a página dentro da pasta da língua ('' ou 'guide/').
  var root = html.getAttribute('data-root') || '';
  var page = html.getAttribute('data-page') || '';
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* sem armazenamento: só não lembra */ }

  if (here === 'en' && !saved) {
    var wanted = ((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
    var target = wanted.indexOf('pt') === 0 ? 'pt-BR' : wanted.indexOf('es') === 0 ? 'es' : wanted.indexOf('ru') === 0 ? 'ru' : null;
    if (target) location.replace(root + PATHS[target] + page + location.hash);
  }

  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('[data-lang-choice]') : null;
    if (!a) return;
    try { localStorage.setItem(KEY, a.getAttribute('data-lang-choice')); } catch (e) { /* ignora */ }
    if (location.hash) a.setAttribute('href', a.getAttribute('href') + location.hash);
  }, true);
})();
