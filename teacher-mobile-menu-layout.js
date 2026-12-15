(function () {
  'use strict';
  // Téléphone et tablette : le bouton « ☰ Menu » vit dans la barre haute, à côté du bouton Quitter,
  // au lieu d'occuper une bande entière sous l'en-tête (environ 90 px gagnés en haut de chaque écran).
  const button = document.getElementById('mobileMenuToggle');
  const header = document.querySelector('.topbar');
  if (!button || !header) return;
  const exit = document.getElementById('mobileExitButton');
  if (exit && exit.parentElement === header) header.insertBefore(button, exit);
  else header.appendChild(button);
})();
