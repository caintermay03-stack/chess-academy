/* Welcome message for one user, ready to copy and send */
// passwords typed by the admin in this visit only; never saved
App.passwords = {};
function welcomeText(p, password) {
  const batch = p.batch && byId('batches', p.batch), contact = byId('contacts', p.id) || {};
  const coach = contact.coach || (batch ? nameOf(batch.coach) : '');
  const student = p.role === 'student';
  return [`♟ Welcome to ${CONFIG.academyName}! ♟`, '',
    `Dear ${p.name},`, `Your ${p.role} login is ready.`, '',
    `Website: ${CONFIG.siteUrl || location.origin + location.pathname}`,
    `Name: ${p.name}`, `Username: ${p.username}`, `Password: ${password}`,
    ...(student && batch ? [`Batch: ${batch.name.replace(/ \([^)]*\)$/, '')}`] : []),
    ...(student && coach && coach !== '-' ? [`Coach: ${coach}`] : []), '',
    'How to start:',
    '1. Open the website link in Google Chrome.',
    '2. Enter your username and password, then tap Log in.',
    '3. Tap "Change password" at the top and set your own password.',
    '4. On a phone, open the Chrome menu and tap "Add to Home screen".', '',
    student ? 'You can solve homework puzzles, join live classes, play games and tournaments, and study openings.'
      : 'You can set homework, take live classes, mark attendance and run tournaments.', '',
    'Please do not share your password with others.', '',
    `Regards,\n${CONFIG.academyName}`].join('\n');
}
App.actions.share = async id => {
  const p = byId('profiles', id);
  let password = App.passwords[id], warning = '';
  if (!password) {
    const usual = p.username + '@123';
    try {
      if (await DB.checkPassword(p.username, usual)) password = usual;
      else warning = 'This user does not use the default password, and saved passwords cannot be read. Type it in the message below, or close this and use Reset password first.';
    } catch (e) { password = usual; warning = 'Could not check the password just now. Make sure it is still the default before sending.'; }
  }
  const old = $('#sharebox'); if (old) old.remove();
  const box = document.createElement('div'); box.id = 'sharebox';
  box.innerHTML = `<div class="card"><h3>Welcome message for ${esc(p.name)}</h3>${warning ? `<p class="danger">${esc(warning)}</p>` : ''}
    <textarea></textarea><div class="row"><button data-s="copy">Copy message</button>${navigator.share ? '<button data-s="send">Share</button>' : ''}<button data-s="close">Close</button></div></div>`;
  const text = box.querySelector('textarea'); text.value = welcomeText(p, password || '[type password here]');
  box.onclick = e => {
    const what = e.target.dataset.s;
    if (what === 'close') box.remove();
    if (what === 'send') navigator.share({ text: text.value }).catch(() => {});
    if (what === 'copy') {
      const fallback = () => { text.select(); toast(document.execCommand('copy') ? 'Message copied' : 'Select the text and copy it'); };
      navigator.clipboard ? navigator.clipboard.writeText(text.value).then(() => toast('Message copied'), fallback) : fallback();
    }
  };
  document.body.appendChild(box);
};
