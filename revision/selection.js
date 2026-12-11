/* Galerie de sélection : le client coche les photos qu'il garde (jusqu'à "max"), puis envoie sa sélection.
   La page lit sa liste dans <script type="application/json" id="rev-data"> : id, projet, max, cle, medias
   (chaque photo : src, w, h, f = nom du fichier original, groupe facultatif).
   La sélection est gardée dans le navigateur du client. L'envoi passe par Web3Forms (champ "cle") ;
   sinon, ou si l'envoi échoue, le client envoie le même résumé par courriel ou le copie.
   Le courriel reçu contient un lien « #vue= » qui rouvre la page avec la sélection du client, en lecture seule. */
(function () {
  var D = JSON.parse(document.getElementById('rev-data').textContent);
  var MAX = D.max || 50, COURRIEL = D.courriel || 'info@guillaumerouthier.ca';
  var CLE = 'sel:' + D.id + (D.v ? ':' + D.v : '');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  var pl = function (n, mot) { return n + ' ' + mot + (n > 1 ? 's' : ''); };
  D.medias.forEach(function (m, i) { m.i = i; m.nom = 'Photo ' + (i + 1); });

  function coder(o) {
    var b = new TextEncoder().encode(JSON.stringify(o)), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/[+]/g, '-').replace(/[/]/g, '_').replace(/=+$/, '');
  }
  function decoder(t) {
    var s = atob(t.replace(/-/g, '+').replace(/_/g, '/')), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(b));
  }
  var VUE = null;
  try { var h = /^#vue=(.+)$/.exec(location.hash); if (h) VUE = decoder(h[1]); } catch (e) { VUE = null; }

  // ── état : indices choisis, courriel, envoi
  var etat = { s: [], nom: '', note: '', envoi: null };
  if (VUE) etat = { s: VUE.s || [], nom: VUE.n || '', note: VUE.g || '', envoi: null };
  else try { var sv = JSON.parse(localStorage.getItem(CLE)); if (sv && typeof sv === 'object') etat = Object.assign(etat, sv); } catch (e) {}
  var choisie = function (i) { return etat.s.indexOf(i) >= 0; };
  function sauver() { if (!VUE) try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) {} }

  var tInfo;
  function info(t) { var b = $('#rv-info'); b.textContent = t; b.hidden = false; clearTimeout(tInfo); tInfo = setTimeout(function () { b.hidden = true; }, 3200); }

  function basculer(i) {
    if (VUE) return;
    var k = etat.s.indexOf(i);
    if (k >= 0) etat.s.splice(k, 1);
    else if (etat.s.length >= MAX) { info('Vous avez déjà choisi ' + MAX + ' photos. Retirez-en une pour en choisir une autre.'); return; }
    else etat.s.push(i);
    sauver(); rafraichir();
  }

  // ── grille, une section par groupe
  var main = $('#sel-galerie'), groupes = [];
  D.medias.forEach(function (m) { var g = m.groupe || 'Photos'; if (groupes.indexOf(g) < 0) groupes.push(g); });
  groupes.forEach(function (g) {
    var lot = D.medias.filter(function (m) { return (m.groupe || 'Photos') === g; });
    var sec = el('section', 'rv-sec'), tete = el('div', 'rv-sec-h');
    tete.appendChild(el('h2', 'rv-h2', g)); var c = el('span', 'rv-compte'); tete.appendChild(c);
    sec.appendChild(tete);
    var grille = el('div', 'sel-grille');
    lot.forEach(function (m) {
      var carte = el('div', 'sel-carte'); carte.id = 'photo-' + m.i;
      var b = el('button', 'sel-media'); b.type = 'button';
      b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Choisir ' + m.nom);
      var im = el('img'); im.src = m.src; im.alt = m.nom; im.loading = 'lazy'; im.decoding = 'async';
      if (m.w && m.h) { im.width = m.w; im.height = m.h; }
      var coche = el('span', 'sel-coche'); coche.setAttribute('aria-hidden', 'true');
      b.appendChild(im); b.appendChild(coche);
      b.addEventListener('click', function () { basculer(m.i); });
      var ligne = el('div', 'sel-ligne');
      ligne.appendChild(el('span', 'sel-nom', m.nom));
      var z = el('button', 'sel-agrandir', 'Agrandir'); z.type = 'button'; z.setAttribute('aria-label', 'Agrandir ' + m.nom);
      z.addEventListener('click', function () { ouvrirZoom(m.i); });
      ligne.appendChild(z);
      carte.appendChild(b); carte.appendChild(ligne); grille.appendChild(carte);
      m.carte = carte; m.bouton = b;
    });
    sec.appendChild(grille); main.appendChild(sec);
    sec._g = { lot: lot, compte: c };
  });

  var filtre = false;
  function rafraichir() {
    var n = etat.s.length;
    D.medias.forEach(function (m) {
      var on = choisie(m.i);
      m.carte.classList.toggle('est-choisie', on);
      m.bouton.setAttribute('aria-pressed', on ? 'true' : 'false');
      m.carte.hidden = filtre && !on;
    });
    document.querySelectorAll('#sel-galerie .rv-sec').forEach(function (s) {
      var lot = s._g.lot, k = lot.filter(function (m) { return choisie(m.i); }).length;
      s._g.compte.textContent = pl(lot.length, 'photo') + (k ? ' · ' + k + ' choisie' + (k > 1 ? 's' : '') : '');
      s.hidden = filtre && !k;
    });
    $('#rv-nb').textContent = n + ' sur ' + MAX + ' photos choisies';
    $('#sel-jauge i').style.width = Math.min(100, n / MAX * 100) + '%';
    var bEnv = $('#sel-envoyer');
    bEnv.textContent = n ? 'Envoyer ma sélection (' + n + ')' : 'Envoyer ma sélection';
    $('#sel-filtre').textContent = filtre ? 'Voir toutes les photos' : 'Voir ma sélection';
    $('#sel-filtre').hidden = !n && !filtre;
    var e = etat.envoi;
    $('#rv-envoye').hidden = !e || !!VUE;
    if (e) $('#rv-envoye-txt').innerHTML = '<b>Sélection envoyée</b> le ' + e.quand + '. Vous pouvez encore la modifier et la renvoyer.';
  }
  $('#sel-filtre').addEventListener('click', function () { filtre = !filtre; rafraichir(); window.scrollTo({ top: $('#sel-galerie').offsetTop - 20 }); });

  // ── résumé et envoi
  var dlg = $('#rv-dlg');
  var liste = function () { return etat.s.slice().sort(function (a, b) { return a - b; }).map(function (i) { return D.medias[i]; }); };
  var lien = function () { return location.href.split('#')[0] + '#vue=' + coder({ s: etat.s.slice().sort(function (a, b) { return a - b; }), n: (etat.nom || '').trim(), g: (etat.note || '').trim() }); };
  var sujet = function () { return 'Sélection de photos · ' + D.projet + ' (' + etat.s.length + ')'; };
  function message() {
    var L = ['SÉLECTION DE PHOTOS · ' + D.projet, etat.s.length + ' photos choisies sur ' + D.medias.length + ' (maximum ' + MAX + ')', ''];
    if ((etat.nom || '').trim()) L.push('De : ' + etat.nom.trim(), '');
    liste().forEach(function (m) { L.push(m.nom + ' · ' + (m.f || m.src.split('/').pop()) + (m.groupe ? ' · ' + m.groupe : '')); });
    if ((etat.note || '').trim()) L.push('', 'Commentaires généraux :', etat.note.trim());
    L.push('', 'Voir la sélection : ' + lien());
    return L.join('\n');
  }
  function ouvrir() {
    var n = etat.s.length;
    if (!n) { info('Cliquez d\'abord sur les photos que vous voulez garder.'); return; }
    $('#rv-dlg-form').hidden = false; $('#rv-dlg-ok').hidden = true; $('#rv-alerte').hidden = true; $('#rv-envoyer').hidden = false; $('#rv-nom-err').hidden = true;
    $('#rv-dlg-p').textContent = n < MAX
      ? 'Vous avez choisi ' + pl(n, 'photo') + ' sur ' + MAX + ' possibles. Vous pouvez en ajouter avant d\'envoyer, ou envoyer tel quel.'
      : 'Vous avez choisi vos ' + MAX + ' photos.';
    var ul = $('#sel-recap'); ul.textContent = '';
    liste().forEach(function (m) { var li = el('li'), im = el('img'); im.src = m.src; im.alt = m.nom; im.loading = 'lazy'; li.appendChild(im); ul.appendChild(li); });
    $('#rv-nom').value = etat.nom || '';
    dlg.showModal();
  }
  $('#sel-envoyer').addEventListener('click', ouvrir);
  $('#rv-annuler').addEventListener('click', function () { dlg.close(); });
  $('#rv-fermer').addEventListener('click', function () { dlg.close(); });
  $('#rv-nom').addEventListener('input', function () { etat.nom = this.value; sauver(); });
  var gen = $('#sel-general');
  gen.value = etat.note || '';
  gen.addEventListener('input', function () { etat.note = this.value; sauver(); });
  function reussi(parCourriel) {
    var d = new Date();
    etat.envoi = { quand: d.toLocaleDateString('fr-CA', { day: 'numeric', month: 'long' }) + ' à ' + d.toLocaleTimeString('fr-CA', { hour: '2-digit', minute: '2-digit' }) };
    sauver(); rafraichir();
    $('#rv-dlg-form').hidden = true; $('#rv-dlg-ok').hidden = false;
    $('#rv-ok-t').textContent = parCourriel ? 'Votre courriel est prêt.' : 'Sélection envoyée, merci.';
    $('#rv-ok-p').textContent = parCourriel ? 'Il reste à appuyer sur Envoyer dans votre application de courriel pour que Guillaume la reçoive.' : 'Guillaume a reçu vos ' + pl(etat.s.length, 'photo') + ' et vous revient pour la suite.';
    $('#rv-fermer').focus();
  }
  function secours() {
    $('#rv-alerte').hidden = false; $('#rv-envoyer').hidden = true;
    $('#rv-mailto').href = 'mailto:' + COURRIEL + '?subject=' + encodeURIComponent(sujet()) + '&body=' + encodeURIComponent(message());
  }
  $('#rv-envoyer').addEventListener('click', function () {
    var b = this, ch = $('#rv-nom'), ok = /^[^ @]+@[^ @]+[.][^ @]+$/.test((etat.nom || '').trim());
    $('#rv-nom-err').hidden = ok; ch.setAttribute('aria-invalid', ok ? 'false' : 'true');
    if (!ok) { ch.focus(); return; }
    if (!D.cle) { secours(); return; }
    var o = { access_key: D.cle, subject: sujet(), from_name: D.projet, email: etat.nom.trim(), botcheck: '' };
    o['Sélection'] = etat.s.length + ' photos sur ' + D.medias.length;
    o['Photos choisies'] = liste().map(function (m) { return m.nom + ' · ' + (m.f || m.src.split('/').pop()); }).join('\n');
    if ((etat.note || '').trim()) o['Commentaires généraux'] = etat.note.trim();
    o['Voir la sélection'] = lien();
    b.disabled = true; var lib = b.textContent; b.textContent = 'Envoi en cours…';
    fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(o) })
      .then(function (r) { return r.json(); }).then(function (j) { if (j && j.success) reussi(false); else secours(); })
      .catch(secours).then(function () { b.disabled = false; b.textContent = lib; });
  });
  $('#rv-mailto').addEventListener('click', function () { setTimeout(function () { reussi(true); }, 600); });
  $('#rv-copier').addEventListener('click', function () {
    var b = this, t = message();
    var fin = function () { b.textContent = 'Résumé copié'; setTimeout(function () { b.textContent = 'Copier le résumé'; }, 2500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(fin, function () {});
  });

  // ── photo en grand, avec le bouton pour la choisir
  var zoom = $('#sel-zoom'), zi = 0;
  function montrer() {
    var m = D.medias[zi];
    $('#sel-zoom-img').src = m.src; $('#sel-zoom-img').alt = m.nom;
    $('#sel-zoom-nom').textContent = m.nom + ' sur ' + D.medias.length;
    var on = choisie(m.i), b = $('#sel-zoom-choisir');
    b.textContent = on ? 'Choisie ✓' : 'Choisir cette photo';
    b.classList.toggle('est-principal', !on);
    b.hidden = !!VUE;
  }
  function ouvrirZoom(i) { zi = i; montrer(); zoom.showModal(); }
  function pas(d) { zi = (zi + d + D.medias.length) % D.medias.length; montrer(); }
  $('#sel-zoom-g').addEventListener('click', function () { pas(-1); });
  $('#sel-zoom-d').addEventListener('click', function () { pas(1); });
  $('#sel-zoom-x').addEventListener('click', function () { zoom.close(); });
  $('#sel-zoom-choisir').addEventListener('click', function () { basculer(zi); montrer(); });
  zoom.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') pas(-1); else if (e.key === 'ArrowRight') pas(1); });
  zoom.addEventListener('close', function () { D.medias[zi].carte.scrollIntoView({ block: 'nearest' }); });
  [dlg, zoom].forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); });
  $('#rv-envoye-b').addEventListener('click', ouvrir);

  // ── vue de Guillaume : seulement la sélection du client, en lecture seule
  if (VUE) {
    document.body.classList.add('est-vue');
    filtre = true;
    var qui = (VUE.n || '').trim();
    $('.rv-top-k').textContent = 'Réponse du client';
    $('.rv-k').textContent = 'Sélection reçue';
    $('#rv-lead').textContent = (qui ? qui + ' a' : 'Le client a') + ' choisi ' + pl(etat.s.length, 'photo') + ' sur ' + D.medias.length + '.';
    gen.readOnly = true; if (!(VUE.g || '').trim()) gen.placeholder = 'Aucun commentaire général';
    $('.sel-barre-actions').hidden = true;
  }
  rafraichir();
})();
