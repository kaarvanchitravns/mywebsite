/* KAARVAN forms.
   Every form carries data-endpoint (FormSubmit AJAX) and a mailto: action as
   the no-JavaScript fallback. We post JSON, keep the visitor on the page, and
   never clear what they typed unless it actually went. */
(function () {
  /* Counts for Google Analytics: which buttons work. Never anything a visitor typed. */
  function count(name, params) {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    if (/^https:\/\/wa\.me\//.test(a.href)) count('whatsapp_click');
    else if (/^https:\/\/app\.kaarvan\.in\/login/.test(a.href)) count('trial_click', { button: a.textContent.trim().slice(0, 40) });
  });

  var EMAIL = 'sales@kaarvan.in';
  var forms = document.querySelectorAll('form[data-endpoint]');
  if (!forms.length) return;

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text) n.textContent = text;
    return n;
  }

  function show(box, kind, nodes) {
    box.className = 'form-status is-' + kind;
    while (box.firstChild) box.removeChild(box.firstChild);
    nodes.forEach(function (n) {
      box.appendChild(typeof n === 'string' ? document.createTextNode(n) : n);
    });
  }

  function collect(form) {
    var out = {};
    Array.prototype.forEach.call(form.elements, function (f) {
      if (!f.name || f.name === 'website' || f.type === 'submit' || f.matches(':disabled')) return;
      if (f.type === 'radio' && !f.checked) return;
      if (f.type === 'checkbox') { out[f.name] = f.checked ? 'Yes' : 'No'; return; }
      var v = (f.value || '').trim();
      if (v) out[f.name] = v;
    });
    return out;
  }

  /* Backup when the form service is down: the visitor's own WhatsApp, with
     what they typed already filled in. Nothing goes until they press send. */
  function whatsappHref(subject, d) {
    var text = [subject].concat(Object.keys(d).filter(function (k) { return k !== 'form_type'; }).map(function (k) {
      return k.replace('fastag', 'FASTag').replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }) + ': ' + d[k];
    })).join('\n');
    return 'https://wa.me/918808288990?text=' + encodeURIComponent(text);
  }

  function mailtoHref(subject, d) {
    var body = Object.keys(d).map(function (k) {
      return k.replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }) + ': ' + d[k];
    }).join('\n');
    return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  }

  /* On a phone, move the help button away while a form is on screen. */
  if ('IntersectionObserver' in window) {
    var seen = [];
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        var i = seen.indexOf(x.target);
        if (x.isIntersecting && i < 0) seen.push(x.target);
        if (!x.isIntersecting && i > -1) seen.splice(i, 1);
      });
      document.documentElement.classList.toggle('k-form-on', seen.length > 0);
    }, { rootMargin: '-35% 0px 0px 0px' });
    Array.prototype.forEach.call(forms, function (f) { io.observe(f); });
  }

  Array.prototype.forEach.call(forms, function (form) {
    var box = form.querySelector('.form-status');
    var btn = form.querySelector('button[type="submit"]');
    var endpoint = (form.getAttribute('data-endpoint') || '').trim();
    var subject = form.getAttribute('data-subject') || 'KAARVAN website';
    var label = btn ? btn.textContent : 'Send';

    /* "Talk to KAARVAN": one form for everything. The choice sets the extra
       FASTag fields and the email subject. ?for=gps in the link picks it. */
    function sync() {
      var r = form.querySelector('input[name="need"]:checked');
      var k = r ? r.getAttribute('data-for') : '';
      Array.prototype.forEach.call(form.querySelectorAll('[data-extra]'), function (x) {
        x.disabled = x.hidden = x.getAttribute('data-extra') !== k;
      });
      if (form.elements.number_of_vehicles) form.elements.number_of_vehicles.required = k !== 'other';
      subject = r && k !== 'other' ? r.value + ' enquiry' : 'KAARVAN enquiry';
    }
    if (form.hasAttribute('data-talk')) {
      var m = /[?&]for=([a-z-]+)/.exec(location.search);
      var pick = m && form.querySelector('input[data-for="' + m[1] + '"]');
      if (pick) pick.defaultChecked = pick.checked = true;
      form.addEventListener('change', sync);
      form.addEventListener('reset', function () { setTimeout(sync, 0); });
      sync();
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (form.elements.website && form.elements.website.value) return;  // a bot filled the hidden field
      if (!form.checkValidity()) { form.reportValidity(); return; }

      var d = collect(form);
      var who = d.name ? ' from ' + d.name : '';

      if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Sending…'; }
      show(box, 'info', ['Sending…']);

      var body = { _subject: subject + who, _template: 'table', _captcha: 'false' };
      Object.keys(d).forEach(function (k) { body[k] = d[k]; });

      /* Do not leave the visitor waiting on a service that never answers. */
      var stop = window.AbortController ? new AbortController() : null;
      var timer = stop && setTimeout(function () { stop.abort(); }, 15000);

      fetch(endpoint, {
        signal: stop ? stop.signal : undefined,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body)
      })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json().catch(function () { return {}; });
        })
        .then(function (res) {
          if (!res || (res.success !== true && res.success !== 'true')) throw new Error('not accepted');
          if (/activat|confirm/i.test(String(res.message || ''))) {
            show(box, 'info', [
              el('strong', {}, 'Not delivered yet. '),
              'The form service is waiting for the inbox to be confirmed. Please write to ',
              el('a', { href: 'mailto:' + EMAIL }, EMAIL),
              ', or ',
              el('a', { href: mailtoHref(subject + who, d) }, 'open an email with your details filled in'),
              '.'
            ]);
            return;
          }
          count('generate_lead', { lead_type: subject });
          show(box, 'success', ['Thank you. This has reached the KAARVAN team and we will come back to you.']);
          form.reset();
        })
        .catch(function () {
          count('enquiry_not_sent', { lead_type: subject });
          var mail = el('span', {}, 'or email ');
          mail.appendChild(el('a', { href: mailtoHref(subject + who, d) }, EMAIL));
          show(box, 'error', [
            el('span', {}, 'We could not send it just now. Your details are safe on this page. Send them to us on WhatsApp instead.'),
            el('a', { 'class': 'btn form-wa', href: whatsappHref(subject, d), target: '_blank', rel: 'noopener' }, 'Send on WhatsApp'),
            mail
          ]);
        })
        .then(function () {
          clearTimeout(timer);
          if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = label; }
        });
    });
  });
})();


// LUMA AI chat: loads the conversational assistant into the LUMA panel on every page.
(function () {
  var s = document.createElement("script");
  s.src = "/assets/luma-chat.js?v=20261229d";
  s.defer = true;
  document.head.appendChild(s);
})();
