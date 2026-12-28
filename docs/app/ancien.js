// Écrit pour les très vieux navigateurs : le reste de Farix ne s'y ouvre pas, il faut au moins dire pourquoi.
(function () {
  if (window.structuredClone) return;
  document.getElementById('question').textContent = window.farixPont
    ? 'Farix a besoin d\'une mise à jour de votre téléphone. Ouvrez le Play Store, cherchez « Android System WebView », touchez « Mettre à jour », puis rouvrez Farix. Faites pareil pour Chrome.'
    : 'Farix a besoin d\'une version plus récente de votre navigateur. Mettez-le à jour, puis rouvrez Farix.';
})();
