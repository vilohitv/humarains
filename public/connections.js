/* Email connection: picking a provider fills in its server settings and shows the one thing to know about it. */
(function () {
  'use strict';
  var PROVIDERS = {
    gmail:   ['imap.gmail.com', 'smtp.gmail.com', 'Gmail needs an app password, not your usual one. Turn on 2-Step Verification, then <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">create an app password</a>.'],
    outlook: ['outlook.office365.com', 'smtp.office365.com', 'Create an app password in your <a href="https://account.microsoft.com" target="_blank" rel="noopener">Microsoft account security settings</a>. Work accounts may need IT to enable SMTP AUTH.'],
    zoho:    ['imap.zoho.com', 'smtp.zoho.com', 'Zoho needs an <a href="https://accounts.zoho.com/home#security/app-password" target="_blank" rel="noopener">app password</a>.'],
    cpanel:  ['mail.privateemail.com', 'mail.privateemail.com', 'Filled in for Namecheap Private Email. On another cPanel host, change the hosts under Server settings.'],
    other:   ['', '', 'Enter the IMAP and SMTP details from your email provider.'],
  };
  var view = document.getElementById('view-email');
  if (!view) return;
  view.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-provider]'); if (!btn) return;
    var form = btn.closest('.cx-form'), p = PROVIDERS[btn.dataset.provider];
    var n = form.querySelector('[id^="emailUser"]').id.replace('emailUser', '');
    form.querySelectorAll('[data-provider]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
    var set = function (id, v) { document.getElementById(id + n).value = v; };
    set('emailImapHost', p[0]); set('emailSmtpHost', p[1]); set('emailImapPort', '993'); set('emailSmtpPort', '587');
    var hint = form.querySelector('.cx-providers + .cx-hint'); hint.innerHTML = p[2]; hint.hidden = false;
    if (btn.dataset.provider === 'other') form.querySelector('.cx-server').open = true;
  });
  // Connecting with no server filled in: show where it goes.
  view.addEventListener('click', function (e) {
    if (!e.target.closest('#btnSaveEmail, #btnSaveEmail2, #btnTestEmailSetup')) return;
    var form = e.target.closest('.cx-form');
    if (form && !form.querySelector('[id^="emailImapHost"]').value.trim()) form.querySelector('.cx-server').open = true;
  });
})();
