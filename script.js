const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyuw7O0qU9heUQoz03Um-mwkhQswvWW4AobaFFhDgoLy5hRyT8JszXuFBdLyvb4O85j/exec';

const form = document.getElementById('lead-form');
const gclidField = form.elements.namedItem('gclid_field');
const message = form.querySelector('.form-note');
const submitButton = form.querySelector('.submit-btn');

const adParams = new URLSearchParams(window.location.search);
const campaignId = adParams.get('gclid');
const campaignSource = adParams.get('gclsrc');
if (campaignId && (!campaignSource || campaignSource.includes('aw'))) {
  gclidField.value = campaignId;
  try {
    localStorage.setItem('gclid', JSON.stringify({
      value: campaignId,
      expiryDate: Date.now() + 90 * 24 * 60 * 60 * 1000
    }));
  } catch {
    // The current click ID can still be submitted when storage is unavailable.
  }
} else {
  try {
    const stored = JSON.parse(localStorage.getItem('gclid'));
    if (stored?.value && stored.expiryDate > Date.now()) {
      gclidField.value = stored.value;
    }
  } catch {
    // Access to storage is optional for an enquiry.
  }
}

const menu = document.querySelector('.menu-toggle');
const nav = document.getElementById('site-nav');

if (menu && nav) {
  const mobileLayout = window.matchMedia('(max-width: 700px)');

  function toggleMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    nav.toggleAttribute('data-open', open);
  }

  function updateMenu() {
    menu.hidden = !mobileLayout.matches;
    nav.toggleAttribute('data-enhanced', mobileLayout.matches);
    toggleMenu(false);
  }

  menu.addEventListener('click', () => toggleMenu(!nav.hasAttribute('data-open')));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) toggleMenu(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.hasAttribute('data-open')) {
      toggleMenu(false);
      menu.focus();
    }
  });
  mobileLayout.addEventListener('change', updateMenu);
  updateMenu();
}

const dialog = document.getElementById('enquiry-dialog');
const card = document.getElementById('enquiry-card');
const inlineSlot = card.parentElement;
const dialogSlot = document.getElementById('dialog-inner');
let enquiryTrigger;

document.querySelectorAll('[data-enquire]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    if (typeof dialog.showModal !== 'function') return;

    event.preventDefault();
    if (dialog.open) return;

    enquiryTrigger = link;
    inlineSlot.style.minHeight = inlineSlot.offsetHeight + 'px';
    dialogSlot.append(card);
    dialog.showModal();
  });
});

dialog.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;

  inlineSlot.append(card);
  inlineSlot.style.minHeight = '';
  enquiryTrigger?.focus({ preventScroll: true });
});

let visitorIpRequest;
let visitorIp;

function getVisitorIp() {
  visitorIpRequest ??= fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout?.(3500) })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => {
      visitorIp = data?.ip || '';
      return visitorIp;
    })
    .catch(() => '');
  return visitorIpRequest;
}

window.addEventListener('load', async () => {
  const ip = await getVisitorIp();
  if (!ip) return;

  try {
    await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'visitor', ip, timestamp: new Date().toISOString() })
    });
  } catch (error) {
    console.error('Visitor tracking error:', error);
  }
});

window.addEventListener('pagehide', () => {
  if (!visitorIp) return;

  navigator.sendBeacon(SCRIPT_URL, JSON.stringify({
    action: 'visited',
    ip: visitorIp,
    timestamp: new Date().toISOString()
  }));
});

form.addEventListener('input', (event) => {
  event.target.removeAttribute('aria-invalid');
  message.textContent = '';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitButton.disabled) return;

  const fields = new FormData(form);
  const name = fields.get('name').trim();
  const phone = fields.get('phone').replace(/[\s().-]/g, '').replace(/^(?:\+91|91)(?=[6-9]\d{9}$)/, '');

  if (!name || !/^[6-9]\d{9}$/.test(phone)) {
    const field = form.elements.namedItem(name ? 'phone' : 'name');
    field.setAttribute('aria-invalid', 'true');
    message.textContent = name ? 'Enter a valid 10-digit Indian mobile number.' : 'Please enter your name.';
    field.focus();
    return;
  }

  const label = submitButton.textContent;
  message.textContent = '';
  submitButton.disabled = true;
  submitButton.textContent = 'Sending your enquiry…';

  try {
    fields.set('name', name);
    fields.set('phone', phone);
    fields.set('action', 'form_submit');
    fields.set('ip', await getVisitorIp());

    const response = await fetch(SCRIPT_URL, {
      method: 'POST',
      body: fields,
      signal: AbortSignal.timeout?.(20000)
    });
    const result = await response.text();
    if (!response.ok || !/\bSUCCESS\b/.test(result)) {
      throw new Error('The lead endpoint did not confirm the enquiry.');
    }
  } catch (error) {
    console.error('Enquiry error:', error);
    message.textContent = 'We couldn’t send your enquiry. Please try again or contact us by phone.';
    submitButton.disabled = false;
    submitButton.textContent = label;
    return;
  }

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'ec_form_submit',
    user_data: {
      email: fields.get('email') || '',
      phone_number: '+91' + phone
    }
  });
  window.location.href = 'thankyou.html';
});
