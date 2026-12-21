document.addEventListener("DOMContentLoaded", () => {

// Direcciones limpias: si alguien entra con ".html", la barra del navegador muestra la versión sin ".html"
if (/^https?:$/.test(location.protocol) && /\.html$/.test(location.pathname)) {
    const limpia = location.pathname.replace(/index\.html$/, '').replace(/\.html$/, '') || '/';
    history.replaceState(null, '', limpia + location.search + location.hash);
}

    const menuToggle = document.getElementById('menuToggle');
    const navMenu = document.getElementById('navMenu');

    if (menuToggle && navMenu) {
        const navbar = document.querySelector('.navbar');
        const setMenu = (open) => {
            if (navbar) navbar.classList.toggle('menu-open', open);
            navMenu.classList.toggle('active', open);
            menuToggle.classList.toggle('open', open);
            menuToggle.setAttribute('aria-expanded', String(open));
            menuToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
        };

        menuToggle.setAttribute('aria-expanded', 'false');
        menuToggle.setAttribute('aria-controls', 'navMenu');

        menuToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            setMenu(!navMenu.classList.contains('active'));
        });

        navMenu.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => setMenu(false));
        });

        // cerrar al tocar fuera, con Escape o al pasar a escritorio
        document.addEventListener('click', (e) => {
            if (!navMenu.contains(e.target)) setMenu(false);
        });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
        window.addEventListener('resize', () => { if (window.innerWidth > 768) setMenu(false); });

        // marcar la página actual en el menú
        const limpia = (p) => p.replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/+$/, '') || '/';
        const current = limpia(location.pathname);
        navMenu.querySelectorAll('a').forEach(link => {
            const target = limpia(new URL(link.getAttribute('href'), location.href).pathname);
            if (target === current) link.setAttribute('aria-current', 'page');
        });
    }


    // ---- Barra transparente sobre la portada (solo inicio) ----
    const navbarEl = document.querySelector('.navbar');
    if (navbarEl && document.body.classList.contains('home')) {
        const onScroll = () => navbarEl.classList.toggle('scrolled', window.scrollY > 40);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
    }

    // ---- Plano inmersivo del inicio: secuencia de imágenes en un lienzo, controlada por el scroll ----
    (() => {
        const wrap = document.querySelector('.intro-wrap');
        const intro = wrap && wrap.querySelector('.intro');
        if (!intro) return;
        const poster = intro.querySelector('.intro-poster'), canvas = intro.querySelector('.intro-canvas');
        const count = parseInt(intro.dataset.frames, 10) || 0;
        const vertical = window.matchMedia('(max-aspect-ratio: 1/1)').matches;
        const pattern = (vertical && intro.dataset.seqV) || intro.dataset.seqH;
        const url = (i) => pattern.replace('{n}', String(i + 1).padStart(3, '0'));
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const ahorro = navigator.connection && navigator.connection.saveData;

        // Sin efecto (reducir movimiento / ahorro de datos / sin lienzo): portada fija con la foto del resultado
        if (reduced || ahorro || !canvas || !canvas.getContext || !count || !pattern) {
            if (poster && count && pattern) {
                const fija = new Image(); fija.onload = () => { poster.removeAttribute('srcset'); poster.src = fija.src; };
                fija.src = url(count - 1);
                const pic = poster.parentElement; if (pic && pic.tagName === 'PICTURE') pic.querySelectorAll('source').forEach((s) => s.remove());
            }
            return;
        }

        const ctx = canvas.getContext('2d');
        const frames = new Array(count).fill(null);
        const pedidos = new Set();
        let cur = 0, target = 0, pintado = -1;

        // ---- Carga: primero el cuadro 1, luego cada 8, 4, 2 y el resto (así se puede avanzar rápido desde el inicio)
        const pedir = (i) => new Promise((resolve) => {
            if (frames[i] || pedidos.has(i)) return resolve();
            pedidos.add(i);
            const img = new Image(); img.decoding = 'async';
            img.onload = () => { frames[i] = img; if (Math.round(cur) === i || pintado === -1) dibujar(true); resolve(); };
            img.onerror = () => resolve();
            img.src = url(i);
        });
        const orden = []; const visto = new Set();
        [8, 4, 2, 1].forEach((paso) => { for (let i = 0; i < count; i += paso) if (!visto.has(i)) { visto.add(i); orden.push(i); } });
        const cargar = async () => {
            await pedir(0);
            let k = 1; const trabajador = async () => { while (k < orden.length) { const i = orden[k++]; await pedir(i); } };
            await Promise.all([trabajador(), trabajador(), trabajador(), trabajador()]);
        };
        (window.requestIdleCallback ? window.requestIdleCallback : (f) => setTimeout(f, 200))(cargar);

        // ---- Dibujo (la foto cubre toda la pantalla, sin deformarse)
        const ajustarLienzo = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
            const w = Math.round(Math.min(intro.clientWidth * dpr, 1700)), h = Math.round(w * intro.clientHeight / Math.max(1, intro.clientWidth));
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; pintado = -1; }
        };
        const cercano = (i) => { for (let d = 0; d < count; d++) { if (frames[i - d]) return frames[i - d]; if (frames[i + d]) return frames[i + d]; } return null; };
        const dibujar = (forzar) => {
            const i = Math.max(0, Math.min(count - 1, Math.round(cur)));
            const img = cercano(i); if (!img) return;
            if (!forzar && pintado === i) return;
            pintado = i;
            const cw = canvas.width, ch = canvas.height, k = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
            const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
            ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
            canvas.classList.add('is-on');
        };

        // ---- Textos: cada palabra aparece y se disuelve en su tramo del recorrido
        const clamp = (v) => Math.min(1, Math.max(0, v));
        const seg = (p, a, b) => clamp((p - a) / (b - a));
        const ease = (t) => t * t * (3 - 2 * t);
        const escenas = Array.from(intro.querySelectorAll('.intro-scene')).map((el) => {
            const title = el.querySelector('.scene-title'), words = [];
            const parts = title.textContent.trim().split(/\s+/); title.textContent = '';
            parts.forEach((w, i) => { const sp = document.createElement('span'); sp.className = 'w'; sp.textContent = w; title.appendChild(sp); words.push(sp); if (i < parts.length - 1) title.appendChild(document.createTextNode(' ')); });
            return { el, kicker: el.querySelector('.scene-kicker'), words, a: parseFloat(el.dataset.in), b: parseFloat(el.dataset.out) };
        });
        const dim = intro.querySelector('.intro-dim'), logo = intro.querySelector('.intro-content'), bottom = intro.querySelector('.intro-bottom');
        const marca = intro.querySelector('.intro-mark');
        const frentes = (intro.dataset.fronts || '').split(';').filter(Boolean).map((f) => { const [a, b, dir] = f.split(':'); return { a: parseFloat(a), b: parseFloat(b), dir }; });
        // Pasa una posición del cuadro (0 a 1) a píxeles de la pantalla, igual que el lienzo (la foto cubre todo)
        const aPantalla = (u, v) => {
            const ref = frames[0] || { naturalWidth: vertical ? 720 : 1280, naturalHeight: vertical ? 1280 : 720 };
            const cw = intro.clientWidth, ch = intro.clientHeight, k = Math.max(cw / ref.naturalWidth, ch / ref.naturalHeight);
            const dw = ref.naturalWidth * k, dh = ref.naturalHeight * k;
            return [(cw - dw) / 2 + u * dw, (ch - dh) / 2 + v * dh];
        };

        const coreografia = (p) => {
            const l = ease(seg(p, 0.03, 0.12)), fin = ease(seg(p, 0.92, 0.985));              // el logo sale al empezar y vuelve al final
            const yFin = 0.3 * window.innerHeight + 36 * (1 - fin);
            logo.style.opacity = Math.max(1 - l, fin * 0.95).toFixed(3);
            logo.style.transform = fin > 0 ? 'translateY(' + yFin.toFixed(1) + 'px) scale(0.6)' : 'translateY(' + (-28 * l).toFixed(1) + 'px)';
            logo.style.filter = fin > 0 ? (fin < 1 ? 'blur(' + (8 * (1 - fin)).toFixed(1) + 'px)' : '') : (l > 0 ? 'blur(' + (8 * l).toFixed(1) + 'px)' : '');
            // el isotipo (la "A" naranja) viaja sobre el frente de luz en cada transición
            if (marca) {
                let visible = 0, x = 0.5, y = 1.2, giro = 0;
                frentes.forEach((f) => {
                    const s = ease(seg(p, f.a, f.b));
                    if (s <= 0 || s >= 1) return;
                    visible = Math.max(visible, Math.pow(Math.sin(Math.PI * s), 0.7));
                    if (f.dir === 'sube') { x = 0.5; y = 1.08 - 1.18 * s; giro = Math.sin(s * 5) * 6; }
                    else if (f.dir === 'derecha') { x = -0.08 + 1.16 * s; y = 0.5; giro = Math.sin(s * 5) * 6; }
                    else { x = 0.5; y = -0.08 + 1.16 * s; giro = Math.sin(s * 5) * 6; }
                });
                const pt = aPantalla(x, y);
                marca.style.left = pt[0].toFixed(1) + 'px'; marca.style.top = pt[1].toFixed(1) + 'px';
                marca.style.opacity = visible.toFixed(3);
                marca.style.transform = 'rotate(' + giro.toFixed(1) + 'deg) scale(' + (0.75 + 0.45 * visible).toFixed(3) + ')';
            }
            bottom.style.opacity = (1 - ease(seg(p, 0.02, 0.1))).toFixed(3);
            dim.style.opacity = (0.42 - 0.06 * ease(seg(p, 0.04, 0.16)) + 0.12 * ease(seg(p, 0.78, 0.86)) - 0.04 * ease(seg(p, 0.92, 1))).toFixed(3);
            escenas.forEach((e) => {
                const dur = e.b - e.a, out = ease(seg(p, e.b - dur * 0.22, e.b));
                e.el.style.opacity = (p >= e.a - 0.01 && p <= e.b + 0.01 ? 1 - out : 0).toFixed(3);
                e.el.style.filter = out > 0 ? 'blur(' + (6 * out).toFixed(1) + 'px)' : '';
                const k = ease(seg(p, e.a, e.a + dur * 0.12));
                e.kicker.style.opacity = k.toFixed(3);
                e.kicker.style.transform = 'translateY(' + (14 * (1 - k)).toFixed(1) + 'px)';
                e.words.forEach((w, i) => {
                    const s0 = e.a + dur * (0.07 + i * 0.045), t = ease(seg(p, s0, s0 + dur * 0.16));
                    w.style.opacity = t.toFixed(3);
                    w.style.transform = 'translateY(' + (22 * (1 - t)).toFixed(1) + 'px)';
                    w.style.filter = t < 1 ? 'blur(' + (12 * (1 - t)).toFixed(1) + 'px)' : '';
                });
            });
        };

        // ---- Scroll → cuadro (con una pequeña inercia para que se sienta suave)
        wrap.classList.add('is-immersive');
        ajustarLienzo();
        const leerScroll = () => {
            const total = wrap.offsetHeight - window.innerHeight;
            const p = total > 0 ? clamp(-wrap.getBoundingClientRect().top / total) : 0;
            target = p * (count - 1);
        };
        let corriendo = false;
        const paso = () => {
            cur += (target - cur) * 0.16;
            if (Math.abs(target - cur) < 0.01) cur = target;
            dibujar(false); coreografia(cur / (count - 1));
            if (cur !== target) requestAnimationFrame(paso); else corriendo = false;
        };
        const onScroll = () => { leerScroll(); if (!corriendo) { corriendo = true; requestAnimationFrame(paso); } };
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', () => { ajustarLienzo(); onScroll(); });
        leerScroll(); cur = target; dibujar(true); coreografia(cur / (count - 1));
    })();
    // ---- FIN plano inmersivo ----

    // ---- Portada: recorrido automático de fotos de los proyectos ----
    const slides = Array.from(document.querySelectorAll('.intro-slide'));
    const caption = document.getElementById('introCaption');
    if (slides.length > 1) {
        const INTERVAL = 3000;   // milisegundos entre fotos (3000 = 3 s, 2000 = 2 s)
        let current = 0, timer = null;

        const load = (i) => new Promise((resolve) => {
            const img = slides[i].querySelector('img');
            if (!img) return resolve();
            if (img.dataset.src && !img.getAttribute('src')) img.src = img.dataset.src;
            if (img.complete && img.naturalWidth > 0) return resolve();
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', resolve, { once: true });
        });

        const show = (i) => {
            slides[current].classList.remove('is-active');
            slides[current].setAttribute('aria-hidden', 'true');
            slides[i].classList.add('is-active');
            slides[i].removeAttribute('aria-hidden');
            if (caption && slides[i].dataset.project !== slides[current].dataset.project) {
                caption.classList.add('is-changing');
                setTimeout(() => { caption.textContent = slides[i].dataset.project; caption.classList.remove('is-changing'); }, 400);
            }
            current = i;
        };

        const next = async () => {
            const i = (current + 1) % slides.length;
            await load(i);
            show(i);
            load((i + 1) % slides.length);   // precarga la siguiente
        };

        const start = () => { if (!timer) timer = setInterval(next, INTERVAL); };   // avanza solo aunque el sistema tenga animaciones reducidas (es un fundido suave)
        const stop = () => { clearInterval(timer); timer = null; };

        window.addEventListener('load', () => { load(1); start(); });
        document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    }


    // ---- WhatsApp: utilidades compartidas por los formularios ----
    const WHATSAPP = '525650339854';
    const clean = (v) => v.replace(/\s+/g, ' ').trim();
    const openWhatsApp = (lines) => {
        const url = 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(lines.join('\n'));
        const win = window.open(url, '_blank', 'noopener');
        if (!win) window.location.href = url;   // por si el navegador bloquea la pestaña nueva
    };

    // ---- Formulario de CONTACTO (general) ----
    const form = document.getElementById('contactForm');
    if (form) {
        const errorBox = document.getElementById('formError');
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const campos = [
                ['nombre', clean(form.nombre.value), 'tu nombre'],
                ['motivo', form.motivo.value, 'el motivo'],
                ['mensaje', form.mensaje.value.trim(), 'un mensaje']
            ];
            const faltan = campos.filter(([, val]) => !val);
            campos.forEach(([id, val]) => form[id].closest('.field').classList.toggle('has-error', !val));
            if (faltan.length) {
                errorBox.textContent = 'Por favor completa: ' + faltan.map(f => f[2]).join(', ') + '.';
                errorBox.hidden = false;
                form[faltan[0][0]].focus();
                return;
            }
            errorBox.hidden = true;
            openWhatsApp([
                'Hola Adarve Arquitectura, quisiera ponerme en contacto con ustedes.',
                '',
                '*Nombre:* ' + campos[0][1],
                '*Motivo:* ' + campos[1][1],
                '*Mensaje:* ' + campos[2][1]
            ]);
            form.reset();   // limpia el formulario después de enviar
            form.querySelectorAll('.has-error').forEach(el => el.classList.remove('has-error'));
        });
        form.addEventListener('input', (e) => {
            const field = e.target.closest('.field');
            if (field && e.target.value.trim()) field.classList.remove('has-error');
        });
    }

    // ---- Cuestionarios de SERVICIOS ("Quiero este servicio") ----
    // Preguntas del cuestionario (las mismas del formulario de Tally). Se usan en los 5 servicios.
    // Edita aquí: type = text | select | textarea | checks ; required: true las vuelve obligatorias
    const PREGUNTAS = [
        { id: 'nombre', label: 'Nombre', type: 'text', required: true, autocomplete: 'name' },
        { id: 'ciudad', label: 'Ciudad/Colonia', type: 'text', required: true },
        { id: 'terreno', label: '¿Cuentas con terreno o inmueble?', type: 'select', required: true,
          options: ['Sí, tengo terreno', 'Sí, tengo inmueble', 'Todavía no'] },
        { id: 'm2', label: '¿Cuántos m² tiene tu terreno?', type: 'text', optional: true, format: 'number', decimal: true, suffix: ' m²', placeholder: 'Ej. 1,200' },
        { id: 'planos', label: '¿Tienes planos, estructura o algún levantamiento?', type: 'checks', optional: true,
          options: ['Planos', 'Estructura', 'Levantamiento', 'Ninguno'] },
        { id: 'presupuesto', label: '¿Qué presupuesto tienes pensado?', type: 'text', optional: true, format: 'number', prefix: '$', placeholder: 'Ej. 4,000,000' },
        { id: 'inicio', label: '¿Cuándo te gustaría iniciar?', type: 'text', optional: true, placeholder: 'Ej. enero 2027' }
    ];
    const SERVICES = {
        llave: { nombre: 'Paquete integral llave en mano', campos: PREGUNTAS },
        diseno: { nombre: 'Diseño Arquitectónico', campos: PREGUNTAS },
        construccion: { nombre: 'Construcción', campos: PREGUNTAS },
        supervision: { nombre: 'Supervisión de obra', campos: PREGUNTAS },
        tramites: { nombre: 'Trámites y permisos', campos: PREGUNTAS }
    };

    const dialog = document.getElementById('serviceDialog');
    if (dialog) {
        const sform = document.getElementById('serviceForm');
        const box = sform.querySelector('.dialog-fields');
        const title = document.getElementById('serviceDialogTitle');
        const err = document.getElementById('serviceError');
        let actual = null;

        const labelHtml = (f) => f.label + (f.optional ? ' <span class="optional">(opcional)</span>' : '');
        const fieldHtml = (f) => {
            const id = 'sf-' + f.id;
            if (f.type === 'select') {
                return `<div class="field" data-id="${f.id}"><label for="${id}">${labelHtml(f)}</label>
                    <select id="${id}" name="${f.id}"><option value="" selected disabled>Selecciona una opción</option>${f.options.map(o => `<option>${o}</option>`).join('')}</select></div>`;
            }
            if (f.type === 'textarea') {
                return `<div class="field" data-id="${f.id}"><label for="${id}">${labelHtml(f)}</label><textarea id="${id}" name="${f.id}" rows="4" maxlength="600"></textarea></div>`;
            }
            if (f.type === 'checks') {
                return `<fieldset class="field" data-id="${f.id}"><legend>${labelHtml(f)}</legend>${f.options.map(o => `<label class="check"><input type="checkbox" name="${f.id}" value="${o}"> ${o}</label>`).join('')}</fieldset>`;
            }
            return `<div class="field" data-id="${f.id}"><label for="${id}">${labelHtml(f)}</label>
                <input type="text" id="${id}" name="${f.id}" maxlength="100"${f.format ? ` inputmode="${f.decimal ? 'decimal' : 'numeric'}" data-format="number"${f.decimal ? ' data-decimal="1"' : ''}` : ''}${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}${f.placeholder ? ` placeholder="${f.placeholder}"` : ''}></div>`;
        };
        const valueOf = (f) => {
            if (f.type === 'checks') return Array.from(sform.querySelectorAll(`input[name="${f.id}"]:checked`)).map(i => i.value).join(', ');
            const el = sform.elements[f.id];
            return f.type === 'textarea' ? el.value.trim() : clean(el.value);
        };

        document.querySelectorAll('[data-service]').forEach((btn) => {
            btn.addEventListener('click', () => {
                actual = SERVICES[btn.dataset.service];
                if (!actual) return;
                if (typeof dialog.showModal !== 'function') {            // navegador muy antiguo: mensaje directo
                    openWhatsApp(['Hola Adarve Arquitectura, tengo interés en este servicio: *' + actual.nombre + '*']);
                    return;
                }
                title.textContent = actual.nombre;
                box.innerHTML = actual.campos.map(fieldHtml).join('');
                err.hidden = true;
                document.body.classList.add('modal-open');
                dialog.showModal();
                dialog.scrollTop = 0;
                title.focus();
            });
        });

        // Da formato de miles (4,000,000) mientras se escribe, conservando la posición del cursor
        const formatNumber = (raw, decimal) => {
            let s = raw.replace(/[^\d.]/g, '');
            if (!decimal) s = s.replace(/\./g, '');
            else {
                const i = s.indexOf('.');
                if (i !== -1) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '').slice(0, 2);
            }
            let [ent, dec] = s.split('.');
            ent = ent.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
            return dec !== undefined ? ent + '.' + dec : ent;
        };
        sform.addEventListener('input', (e) => {
            const el = e.target;
            if (el.dataset.format !== 'number') return;
            const pos = el.selectionStart;
            const significativos = el.value.slice(0, pos).replace(/[^\d.]/g, '').length;
            el.value = formatNumber(el.value, !!el.dataset.decimal);
            let n = 0, nueva = 0;
            while (nueva < el.value.length && n < significativos) { if (/[\d.]/.test(el.value[nueva])) n++; nueva++; }
            el.setSelectionRange(nueva, nueva);
        });

        const cerrar = () => dialog.close();
        document.getElementById('serviceClose').addEventListener('click', cerrar);
        dialog.addEventListener('click', (e) => { if (e.target === dialog) cerrar(); });   // clic en el fondo
        dialog.addEventListener('close', () => document.body.classList.remove('modal-open'));

        sform.addEventListener('input', (e) => {
            const field = e.target.closest('.field');
            if (field) field.classList.remove('has-error');
        });

        sform.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!actual) return;
            const faltan = [];
            actual.campos.forEach((f) => {
                const vacio = !valueOf(f);
                const falta = !!(f.required && vacio);
                sform.querySelector(`.field[data-id="${f.id}"]`).classList.toggle('has-error', falta);
                if (falta) faltan.push(f);
            });
            if (faltan.length) {
                err.textContent = 'Por favor completa: ' + faltan.map(f => f.label.toLowerCase().replace(/[¿?]/g, '')).join(', ') + '.';
                err.hidden = false;
                const primero = sform.querySelector(`.field[data-id="${faltan[0].id}"]`);
                (primero.querySelector('input, select, textarea') || primero).focus();
                return;
            }
            err.hidden = true;
            const lineas = ['Hola Adarve Arquitectura, tengo interés en este servicio: *' + actual.nombre + '*', ''];
            actual.campos.forEach((f) => { const v = valueOf(f); if (v) lineas.push('*' + f.label.replace(/[¿?]/g, '') + ':* ' + (f.prefix || '') + v + (f.suffix || '')); });
            openWhatsApp(lineas);
            dialog.close();   // cierra la ventana emergente al enviar
        });
    }


    // ---- Comparador render / obra (arrastrar) ----
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.querySelectorAll('.compare').forEach((el) => {
        const handle = el.querySelector('.compare-handle');

        // Proporción real: el marco toma la medida de la foto del resultado, y la otra foto se ajusta a ese mismo tamaño
        const imgAfter = el.querySelector('.compare-after'), imgBefore = el.querySelector('.compare-before');
        const ajustar = () => {
            if (!imgAfter || !imgAfter.naturalWidth || !imgAfter.naturalHeight) return;
            const ar = imgAfter.naturalWidth / imgAfter.naturalHeight;
            el.style.setProperty('--ar', ar.toFixed(4));
            if (imgBefore && imgBefore.naturalWidth && imgBefore.naturalHeight) {
                const br = imgBefore.naturalWidth / imgBefore.naturalHeight;
                el.classList.toggle('is-mismatch', Math.abs(br - ar) / ar > 0.08);
            }
        };
        [imgAfter, imgBefore].forEach((img) => { if (!img) return; if (img.complete) ajustar(); img.addEventListener('load', ajustar); });
        let split = 50, dragging = false, startX = 0, startY = 0;

        const setSplit = (v) => {
            split = Math.max(0, Math.min(100, v));
            el.style.setProperty('--split', split + '%');
            handle.setAttribute('aria-valuenow', String(Math.round(split)));
        };
        const fromPointer = (e) => {
            const r = el.getBoundingClientRect();
            setSplit(((e.clientX - r.left) / r.width) * 100);
        };

        el.addEventListener('pointerdown', (e) => {
            el.classList.remove('is-hinting');
            startX = e.clientX; startY = e.clientY;
            if (e.pointerType === 'mouse') {          // con mouse: salta al clic y arrastra
                dragging = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} fromPointer(e);
            }
        });
        el.addEventListener('pointermove', (e) => {
            if (!dragging && e.pointerType !== 'mouse' && e.buttons) {
                // con el dedo: solo arrastra si el movimiento es horizontal (así el scroll vertical no mueve la barra)
                const dx = Math.abs(e.clientX - startX), dy = Math.abs(e.clientY - startY);
                if (dx > 6 && dx > dy) { dragging = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} }
            }
            if (dragging) fromPointer(e);
        });
        const end = () => { dragging = false; };
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => el.addEventListener(t, end));

        handle.addEventListener('keydown', (e) => {
            const step = e.shiftKey ? 10 : 5;
            if (e.key === 'ArrowLeft') { setSplit(split - step); e.preventDefault(); }
            else if (e.key === 'ArrowRight') { setSplit(split + step); e.preventDefault(); }
            else if (e.key === 'Home') { setSplit(0); e.preventDefault(); }
            else if (e.key === 'End') { setSplit(100); e.preventDefault(); }
        });

        // Pista de movimiento: al llegar a la vista, la barra se mueve un poco para mostrar que se desliza
        if (!prefersReduced && 'IntersectionObserver' in window) {
            const io = new IntersectionObserver((entries) => {
                if (!entries[0].isIntersecting) return;
                io.disconnect();
                el.classList.add('is-hinting');
                setTimeout(() => setSplit(36), 250);
                setTimeout(() => setSplit(64), 1000);
                setTimeout(() => setSplit(50), 1750);
                setTimeout(() => el.classList.remove('is-hinting'), 2600);
            }, { threshold: 0.6 });
            io.observe(el);
        }
    });

    // ---- Portada con carrusel (Estética Sagitarios) ----
    document.querySelectorAll('.cover-carousel').forEach((root) => {
        const slides = root.querySelectorAll('.cover-slide'), dots = root.querySelectorAll('.cover-dot');
        if (slides.length < 2) return;
        let cur = 0, timer = null;
        const go = (n) => {
            slides[cur].classList.remove('is-active'); dots[cur].classList.remove('is-active');
            cur = (n + slides.length) % slides.length;
            slides[cur].classList.add('is-active'); dots[cur].classList.add('is-active');
        };
        const start = () => { if (!timer) timer = setInterval(() => go(cur + 1), 4000); };
        const stop = () => { clearInterval(timer); timer = null; };
        dots.forEach((d, n) => d.addEventListener('click', () => { go(n); stop(); start(); }));
        root.addEventListener('focusin', stop); root.addEventListener('focusout', start);
        start();
    });

    // ---- Visor de imágenes (lightbox) ----
    const lb = document.getElementById('lightbox');
    const lbLinks = Array.from(document.querySelectorAll('[data-lightbox]'));
    if (lb && lbLinks.length && typeof lb.showModal === 'function') {
        const lbImg = lb.querySelector('img'), lbCap = lb.querySelector('figcaption');
        let idx = 0;
        lb.classList.toggle('is-single', lbLinks.length < 2);
        const show = (i) => {
            idx = (i + lbLinks.length) % lbLinks.length;
            const a = lbLinks[idx], thumb = a.querySelector('img');
            lbImg.src = a.href;
            lbImg.alt = thumb ? thumb.alt : '';
            lbCap.textContent = a.dataset.caption || '';
        };
        lbLinks.forEach((a, i) => a.addEventListener('click', (e) => {
            e.preventDefault();
            show(i);
            document.body.classList.add('modal-open');
            lb.showModal();
        }));
        lb.querySelector('.lightbox-close').addEventListener('click', () => lb.close());
        lb.querySelector('.lightbox-prev').addEventListener('click', () => show(idx - 1));
        lb.querySelector('.lightbox-next').addEventListener('click', () => show(idx + 1));
        lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });
        lb.addEventListener('close', () => document.body.classList.remove('modal-open'));
        lb.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') show(idx - 1);
            if (e.key === 'ArrowRight') show(idx + 1);
        });
        let tx = 0;                                                  // deslizar con el dedo para cambiar de imagen
        lb.addEventListener('touchstart', (e) => { tx = e.changedTouches[0].clientX; }, { passive: true });
        lb.addEventListener('touchend', (e) => {
            const dx = e.changedTouches[0].clientX - tx;
            if (Math.abs(dx) > 60) show(idx + (dx < 0 ? 1 : -1));
        }, { passive: true });
    }

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce && typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
        gsap.registerPlugin(ScrollTrigger);

        // Evita que la página "se deslice sola al inicio": ScrollTrigger recalcula posiciones
        // (al volver a la pestaña/app, rotar el celular o terminar de cargar) y, con
        // scroll-behavior: smooth, ese recálculo se veía como un salto animado hacia arriba.
        ScrollTrigger.config({ ignoreMobileResize: true });
        const rootEl = document.documentElement;
        ScrollTrigger.addEventListener('refreshInit', () => { rootEl.style.scrollBehavior = 'auto'; });
        ScrollTrigger.addEventListener('refresh', () => { rootEl.style.scrollBehavior = ''; });

        // Con la clase "no-slide" el elemento solo aparece con desvanecimiento, sin subir (evita el "deslizamiento")
        gsap.from(".fade-in:not(.no-slide)", { duration: 1.2, y: 30, opacity: 0, ease: "power3.out", delay: 0.2 });
        gsap.from(".fade-in.no-slide", { duration: 1.2, opacity: 0, ease: "power2.out", delay: 0.2 });

        gsap.utils.toArray('.slide-up').forEach(element => {
            gsap.from(element, {
                scrollTrigger: { trigger: element, start: "top 85%", toggleActions: "play none none reverse" },
                duration: 1, y: element.classList.contains('no-slide') ? 0 : 40, opacity: 0, ease: "power2.out"
            });
        });
    }
});
