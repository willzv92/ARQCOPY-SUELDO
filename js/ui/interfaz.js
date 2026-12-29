'use strict';

/* Navegación, accesibilidad y estados visuales. Sin cálculos de negocio. */
function sincronizarVistaUI() {
  if (!document.getElementById('appShell')) return;
  const hayDias = document.querySelectorAll('#tbodyDias tr[data-dia]').length > 0;
  const vacio = document.getElementById('inicioVacio');
  if (vacio) vacio.hidden = hayDias;
  document.querySelectorAll('[data-section]').forEach(enlace => {
    const disponible = enlace.dataset.section === 'stepEmpleado' || hayDias;
    enlace.setAttribute('aria-disabled', String(!disponible));
    enlace.tabIndex = disponible ? 0 : -1;
    if (!hayDias) {
      if (enlace.dataset.section === 'stepEmpleado') enlace.setAttribute('aria-current', 'step');
      else enlace.removeAttribute('aria-current');
    }
  });
  const estado = document.getElementById('estadoPlanilla');
  estado.classList.toggle('is-active', hayDias);
  estado.lastElementChild.textContent = hayDias ? 'En edición' : 'Sin generar';
  const mes = document.getElementById('mes');
  const anio = document.getElementById('anio');
  document.getElementById('periodoActual').textContent = `${MESES[Number(mes.value)]} ${anio.value}`;
  if (!hayDias) actualizarResumenFinanciero(null);
  document.querySelectorAll('#tbodyDias input').forEach(input => {
    input.setAttribute('aria-invalid', String(!input.disabled && input.classList.contains('input-error')));
  });
  actualizarAyudaTabla();
}

function actualizarAyudaTabla() {
  const tabla = document.querySelector('.table-wrap');
  const ayuda = document.getElementById('ayudaTabla');
  if (tabla && ayuda && tabla.clientWidth) ayuda.hidden = tabla.scrollWidth <= tabla.clientWidth;
}

(function iniciarInterfaz() {
  const shell = document.getElementById('appShell');
  if (!shell) return; // Compatible con el DOM mínimo de las pruebas del motor.
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = iconoUI(el.dataset.icon); });
  const sidebar = document.getElementById('menuLateral');
  const abrir = document.getElementById('abrirMenu');
  const fondo = document.querySelector('.sidebar-backdrop');
  const mobile = window.matchMedia ? window.matchMedia('(max-width: 1023px)') : { matches: false };
  const sinMovimiento = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let focoPrevio = null;

  function cerrarMenu(restaurarFoco = true) {
    const estabaAbierto = document.body.classList.contains('nav-open');
    document.body.classList.remove('nav-open');
    abrir.setAttribute('aria-expanded', 'false');
    fondo.hidden = true;
    shell.inert = false;
    sidebar.inert = mobile.matches;
    if (mobile.matches) sidebar.setAttribute('aria-hidden', 'true');
    else sidebar.removeAttribute('aria-hidden');
    if (estabaAbierto && restaurarFoco && focoPrevio) {
      const destino = mobile.matches ? focoPrevio : sidebar.querySelector('.brand');
      destino.focus();
    }
  }

  function abrirMenu() {
    if (!mobile.matches) return;
    focoPrevio = document.activeElement;
    sidebar.inert = false;
    sidebar.removeAttribute('aria-hidden');
    shell.inert = true;
    document.body.classList.add('nav-open');
    abrir.setAttribute('aria-expanded', 'true');
    fondo.hidden = false;
    sidebar.querySelector('[data-ui="cerrar-menu"]').focus();
  }

  function activarSeccion(id) {
    document.querySelectorAll('[data-section]').forEach(enlace => {
      if (enlace.dataset.section === id) enlace.setAttribute('aria-current', 'step');
      else enlace.removeAttribute('aria-current');
    });
  }

  document.addEventListener('click', ev => {
    const control = ev.target.closest('[data-ui]');
    if (control) {
      if (control.dataset.ui === 'abrir-menu') abrirMenu();
      if (control.dataset.ui === 'cerrar-menu') cerrarMenu();
      if (control.dataset.ui === 'seleccionar-archivo') document.getElementById('inputImportar').click();
    }
    const enlace = ev.target.closest('[data-section]');
    if (!enlace) return;
    ev.preventDefault();
    if (enlace.getAttribute('aria-disabled') === 'true') return;
    const seccion = document.getElementById(enlace.dataset.section);
    cerrarMenu(false);
    activarSeccion(seccion.id);
    seccion.focus({ preventScroll: true });
    seccion.scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'start' });
  });

  document.addEventListener('keydown', ev => {
    if (!document.body.classList.contains('nav-open')) return;
    if (ev.key === 'Escape') { ev.preventDefault(); cerrarMenu(); }
    if (ev.key !== 'Tab') return;
    const elementos = [...sidebar.querySelectorAll('button, a[href]')].filter(el => el.tabIndex >= 0);
    const primero = elementos[0], ultimo = elementos[elementos.length - 1];
    if (ev.shiftKey && document.activeElement === primero) { ev.preventDefault(); ultimo.focus(); }
    else if (!ev.shiftKey && document.activeElement === ultimo) { ev.preventDefault(); primero.focus(); }
  });

  ['input', 'change'].forEach(tipo => document.addEventListener(tipo, ev => {
    if (ev.target.id === 'inputImportar' && tipo === 'change' && ev.target.files.length) {
      shell.setAttribute('aria-busy', 'true');
      document.getElementById('cargaImportacion').hidden = false;
    }
    sincronizarVistaUI();
  }));

  // Refleja generar, limpiar, importar y cargar sin envolver sus funciones.
  if (window.MutationObserver) {
    const observer = new MutationObserver(sincronizarVistaUI);
    ['tbodyDias', 'statsGrid', 'boletaContainer'].forEach(id => {
      observer.observe(document.getElementById(id), { childList: true, subtree: id === 'tbodyDias' });
    });
    new MutationObserver(() => {
      shell.removeAttribute('aria-busy');
      document.getElementById('cargaImportacion').hidden = true;
    }).observe(document.getElementById('saveStatus'), { childList: true });
  }
  if (window.IntersectionObserver) {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) activarSeccion(visible.target.id);
    }, { rootMargin: '-90px 0px -55% 0px', threshold: 0 });
    document.querySelectorAll('.step-section').forEach(seccion => observer.observe(seccion));
  }
  if (mobile.addEventListener) mobile.addEventListener('change', () => cerrarMenu());
  window.addEventListener('resize', actualizarAyudaTabla);
  cerrarMenu(false);
  sincronizarVistaUI();
})();
