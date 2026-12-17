// Botões "Copiar" dos endereços de doação.
document.addEventListener('click', function (ev) {
  var btn = ev.target && ev.target.closest ? ev.target.closest('button[data-copy], button[data-copy-text]') : null;
  if (!btn) return;
  var box = btn.hasAttribute('data-copy') ? document.getElementById(btn.getAttribute('data-copy')) : null;
  var text = box ? box.textContent : btn.getAttribute('data-copy-text');
  if (!text) return;
  var label = btn.textContent;
  function done() {
    btn.textContent = btn.getAttribute('data-done');
    btn.classList.add('done');
    setTimeout(function () { btn.textContent = label; btn.classList.remove('done'); }, 1800);
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { if (box) selectAll(box); });
  } else if (box) {
    selectAll(box);
    try { if (document.execCommand('copy')) done(); } catch (e) { /* a pessoa copia à mão */ }
  }
});

function selectAll(el) {
  var range = document.createRange();
  range.selectNodeContents(el);
  var sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// Clicar no endereço seleciona ele inteiro.
document.addEventListener('focusin', function (ev) {
  if (ev.target && ev.target.matches && ev.target.matches('.addr')) selectAll(ev.target);
});
