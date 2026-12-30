/* Store builds only: before a new player can enter a name that others see, one tap agrees to the Terms (Google asks for it).
   Asked once, remembered as hl-terms2. Players from before this question are asked too. The website does not contain this file.
   The words live here and not in src/locales, so the website does not download them.
   [..] is the link to the Terms, {..} the link to the privacy page. */
var WORDS = {
  en: ['Other players can see your name, so first please agree to the [Terms] and {Privacy Policy}.', 'I agree'],
  'es-419': ['Los demás jugadores pueden ver tu nombre, así que primero acepta los [Términos] y la {Política de privacidad}.', 'Acepto'],
  fr: ['Les autres joueurs peuvent voir ton nom, alors accepte d’abord les [Conditions] et la {Politique de confidentialité}.', 'J’accepte'],
  'pt-BR': ['Os outros jogadores podem ver seu nome, então primeiro aceite os [Termos de uso] e a {Política de Privacidade}.', 'Aceito'],
  id: ['Pemain lain bisa melihat namamu, jadi setujui dulu [Ketentuan] dan {Kebijakan Privasi}.', 'Setuju'],
  ja: ['名前はほかのプレイヤーにも見えるので、はじめに[利用規約]と{プライバシーポリシー}に同意してね。', '同意する'],
  ar: ['يمكن للاعبين الآخرين رؤية اسمك، لذلك وافق أولًا على [الشروط] و{سياسة الخصوصية}.', 'أوافق'],
  hi: ['दूसरे खिलाड़ी आपका नाम देख सकते हैं, इसलिए पहले [नियम और शर्तों] और {प्राइवेसी पॉलिसी} से सहमत हों।', 'मैं सहमत हूँ'],
  'zh-Hans': ['其他玩家会看到你的名字，所以请先同意[条款]和{隐私政策}。', '同意'],
  'zh-Hant': ['其他玩家會看到你的名字，所以請先同意[服務條款]和{隱私權政策}。', '同意'],
  ko: ['다른 플레이어에게 이름이 보이니, 먼저 [이용약관]과 {개인정보 처리방침}에 동의해 주세요.', '동의']
};
var KEY = 'hl-terms2';   // a new number asks everybody again: do that when something important in the Terms or the privacy page changes
var CSS = '.terms-ask p{color:var(--ink);font-size:18px;line-height:1.75;text-wrap:pretty}' +
  '.terms-ask a{color:var(--ink);font-weight:800;text-underline-offset:3px}' + // no padding: the two links can sit on neighbouring lines, and the later one would take taps meant for the other
 
  '.terms-ask .me svg{width:84px;height:auto;aspect-ratio:100/140;display:block}' +
  ':lang(ko) .terms-ask p{word-break:keep-all}' +
  '.terms-page{display:flex;flex-direction:column}.terms-page .top{display:flex;align-items:center;justify-content:space-between}' +
  '.terms-page .ov-x{position:relative;top:0;right:0;flex:none}' +
  '.terms-page article{overflow:auto;overflow-wrap:anywhere;line-height:1.5}' +
  '.terms-page article h2{font-size:20px;margin:22px 0 4px}.terms-page a{color:var(--ink)}' +
  '.terms-page article p{color:var(--ink);max-width:none;margin:6px 0;font-weight:500}.terms-page ul{padding-left:22px;margin:6px 0}';

// keys: names that were in storage before the game script ran. exit: closes the app.
function createTerms({ window, keys, exit }) {
  const document = window.document;
  const needed = !keys.includes(KEY);
  let state = 'off';   // off, ask, page

  const words = () => WORDS[window.HLI18n.locale()] || WORDS.en;

  function ask() {
    state = 'ask';
    const text = words()[0].replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';')
      .replace(/\[(.+?)\]/, '<a href="terms.html">$1</a>').replace(/\{(.+?)\}/, '<a href="privacy.html">$1</a>');
    window.openOv('<div class="sheet center terms-ask"><h2>High &amp; Low</h2><div class="me">' + window.meBean() + '</div><p>' + text +
      '</p><button class="btn primary big full" id="termsOk"></button></div>');
    const ok = document.getElementById('termsOk');
    ok.textContent = words()[1];
    ok.onclick = agree;
    links(document.querySelector('.terms-ask'));
  }

  function agree() {
    try { window.localStorage.setItem(KEY, '1'); } catch (e) {}
    state = 'off';
    window.closeOv();
    window.sfx('pick');
  }

  // The two pages open inside the game: going to them would lose the room of an invite.
  function links(root) {
    root.querySelectorAll('a').forEach(a => {
      const to = a.getAttribute('href') || '';
      if (/^(terms|privacy)\.html/.test(to)) a.onclick = e => { e.preventDefault(); page(to.split('#')[0]); };
      else if (a.id === 'contact') a.href = 'mailto:' + a.textContent.trim();
      else if (to[0] === '#') a.onclick = e => { e.preventDefault(); const t = document.getElementById(to.slice(1)); if (t) t.scrollIntoView(); };
      else if (/^https:/.test(to)) { a.target = '_blank'; a.rel = 'noopener'; }
      else a.replaceWith(...a.childNodes);
    });
  }

  async function page(file) {
    let article;
    try {
      const r = await window.fetch(file);
      article = new window.DOMParser().parseFromString(await r.text(), 'text/html').querySelector('article');
    } catch (e) {}
    if (state === 'off') return;   // agreed while it was loading
    if (!article || !article.querySelector('h1')) { window.location.href = file; return; }
    article.querySelectorAll('script,nav').forEach(x => x.remove());
    state = 'page';
    window.openOv('<div class="sheet terms-page" lang="en" dir="ltr"><div class="top"><h2></h2><button class="ov-x" id="ovX"><svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M5 5 19 19M19 5 5 19" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/></svg></button></div></div>');
    const title = article.querySelector('h1');
    document.querySelector('.terms-page h2').textContent = title.textContent;
    title.remove();
    const x = document.getElementById('ovX');
    x.setAttribute('aria-label', window.HLI18n.t('Close'));
    x.onclick = ask;
    article.tabIndex = 0;   // arrow keys scroll it
    document.querySelector('.terms-page').append(article);
    links(article);
  }

  return {
    start() {
      if (!needed || typeof window.openOv !== 'function') return;
      document.head.appendChild(document.createElement('style')).textContent = CSS;
      ask();
    },
    // Android Back: from a page to the question, from the question out of the app. False when nothing is asked.
    back() {
      if (state === 'off') return false;
      if (state === 'page') ask(); else exit();
      return true;
    }
  };
}
module.exports = { createTerms, WORDS };
