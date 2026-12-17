// Escolha de língua. Na primeira visita à página em inglês (a raiz), leva para a língua do navegador;
// depois que a pessoa escolhe no seletor, a escolha vale.
(function () {
  var KEY = 'pocket-circus-lang';
  var PATHS = { 'pt-BR': 'pt-br/', es: 'es/', ru: 'ru/' };
  var here = document.documentElement.getAttribute('data-lang');
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* sem armazenamento: só não lembra */ }

  if (here === 'en' && !saved) {
    var wanted = ((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
    var target = wanted.indexOf('pt') === 0 ? 'pt-BR' : wanted.indexOf('es') === 0 ? 'es' : wanted.indexOf('ru') === 0 ? 'ru' : null;
    if (target) location.replace(PATHS[target] + location.hash);
  }

  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('[data-lang-choice]') : null;
    if (!a) return;
    try { localStorage.setItem(KEY, a.getAttribute('data-lang-choice')); } catch (e) { /* ignora */ }
    if (location.hash) a.setAttribute('href', a.getAttribute('href') + location.hash);
  }, true);
})();
