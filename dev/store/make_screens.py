#!/usr/bin/env python3
"""Render the store pictures and the link preview (og.png) from the actual game build.

Run from anywhere:   python3 store/make_screens.py [--only iphone69,android] [--no-marketing]
Needs: `python3 build.py` first (writes artifact.html), python playwright + pillow, and Chrome (or HL_CHROME=<path to a Chromium>).
Output: store/english/iphone69/<n>_<name>.png and store/english/android/<n>_<name>.png: the five captioned pictures to upload,
        og.png in the web root: the picture shown when a link is shared,
        store/shots/<device>/<n>_<name>.png: the plain game screens behind them (--only iphone65,ipad13 makes those sizes),
        store/shots/framed/<n>_<name>.png: the older seven captioned 6.9" pictures,
        store/shots/feature/feature_graphic_1024x500.png.

How it works (no game source is changed):
 - loads artifact.html (the offline test build) with the real fonts from store/fonts injected as data URIs
 - HL_TEST_FILL_MS makes the fill-in opponent show up fast, so Play starts a real duel without a network
 - the dev "Practice" status pill is hidden with one injected CSS rule (.bar .status), nothing else is faked
 - player names / rating are set through localStorage and the opponent's name through G.players
"""
import base64, os, pathlib, sys, time, argparse
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
FONTS = HERE / 'fonts'
OUT = HERE / 'shots'
ENGLISH = HERE / 'english'
SITE_ROOT = ROOT.parent  # og.png sits beside index.html
CHROME = os.environ.get('HL_CHROME') or next((c for c in (
    '/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') if os.path.exists(c)), None)  # None: playwright's own

# device folder -> (CSS width, CSS height, device scale factor) => pixel size
DEVICES = {
    'iphone69': (440, 956, 3),    # 1320x2868  App Store 6.9" iPhone
    'iphone65': (428, 926, 3),    # 1284x2778  App Store 6.5" iPhone
    'ipad13':   (1032, 1376, 2),  # 2064x2752  App Store 13" iPad
    'android':  (432, 864, 2.5),  # 1080x2160 (2:1) Google Play phone: Play allows long side max 2x short side, so 1080x2400 (2.22:1) is out; 1080x1920 crowds the layout
}
ME, OPP = 'Maya', 'Theo'
SECRET = 7421     # the opponent's number
MY_SECRET = 3908  # the number on the pick screen
MY_ELO = 1138

NAMES = ['oops', 'duel', 'last_guess', 'rank_up', 'wardrobe', 'home', 'friends', 'pick']

# Five words or fewer, and true for exactly what the picture shows.
CAPTIONS = {
    'oops': 'Right guess? Splat!',
    'duel': 'Higher or lower?',
    'last_guess': 'Now guess the number',
    'rank_up': 'Climb the ranks',
    'wardrobe': 'Dress your bean',
    'home': 'Pick a range and play',
    'friends': 'Play with friends',
    'pick': 'Pick a secret number',
}

# The set to upload, in gallery order: scene -> name in the file.
STORE = [('duel', 'question'), ('oops', 'knockout'), ('friends', 'friends_room'), ('pick', 'pick_number'), ('wardrobe', 'look')]


def b64(p):
    return base64.b64encode(pathlib.Path(p).read_bytes()).decode()


def font_css():
    css = '@font-face{font-family:"Bagel Fat One";src:url(data:font/woff2;base64,%s)}' % b64(FONTS / 'bagel-fat-one-latin-400-normal.woff2')
    for w in (500, 600, 700, 800):
        css += '@font-face{font-family:"Baloo 2";font-weight:%d;src:url(data:font/woff2;base64,%s)}' % (w, b64(FONTS / f'baloo-2-latin-{w}-normal.woff2'))
    return css


# Hides the dev-only "Practice"/"Live" status pill in the in-game header. Nothing else is touched.
HIDE_CSS = '.bar .status{display:none!important}.prow2 .x{display:none!important}'


def page_html():
    html = (ROOT / 'artifact.html').read_text(encoding='utf-8')
    return ('<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1">'
            '<style>' + font_css() + '[hidden]{display:none!important}' + HIDE_CSS + '</style></head><body>' + html + '</body></html>')


APP_URL = 'https://7289627-cmd.github.io/high-and-low/'  # the public address, so the room's QR code is a real one; answered locally, never fetched
QR_LIB = ROOT.parent / 'vendor' / 'qrcode-1.4.4.js'
PAGE = [b'']


def new_page(b, w, h, dsf, seed_ls=True):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dsf, has_touch=True, is_mobile=False)
    # a real (fake) origin, so localStorage works; every other request is blocked (offline build, fonts are injected)
    ctx.route('**/*', lambda r: r.fulfill(body=PAGE[0], content_type='text/html') if r.request.url == APP_URL
              else r.fulfill(path=str(QR_LIB), content_type='text/javascript') if r.request.url.endswith('/qrcode.js') else r.abort())
    if seed_ls:
        ctx.add_init_script(
            "try{localStorage.setItem('hl-name',JSON.stringify(%r));localStorage.setItem('hl-elo',%d);localStorage.setItem('hl-elo-n','14');"
            "localStorage.setItem('hl-pm',JSON.stringify('m'));localStorage.setItem('hl-wins','47');localStorage.setItem('hl-look',JSON.stringify({c:0,k:6}))}catch(e){}" % (ME, MY_ELO))
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    return ctx, pg, errs


def wait_for(pg, js, timeout=60000, step=100):
    t = time.time()
    while (time.time() - t) * 1000 < timeout:
        if pg.evaluate(js):
            return True
        pg.wait_for_timeout(step)
    return False


def shot(pg, dev, n, name):
    d = OUT / dev
    d.mkdir(parents=True, exist_ok=True)
    p = d / f'{n}_{name}.png'
    pg.screenshot(path=str(p))
    print('  saved', p.relative_to(ROOT))


def force_my_turn(pg):
    pg.evaluate("""(()=>{const me=G.players.findIndex(p=>p.pid===PID);G.turn=me;G.stage='await';G.q=null;G.seq++;
      G.sub=['*'];G.subN=G.players.filter(p=>p.pid!==PID&&p.a).length;publishG()})()""")


def run_device(b, dev, w, h, dsf):
    print(dev, f'{w}x{h}@{dsf} -> {round(w*dsf)}x{round(h*dsf)}')
    ctx, pg, errs = new_page(b, w, h, dsf)
    PAGE[0] = page_html().encode()
    pg.goto(APP_URL)
    pg.wait_for_timeout(2600)                      # let the landscape, clouds and kite settle
    shot(pg, dev, 6, NAMES[5])                     # home: three modes + living landscape

    # wardrobe sheet (the player's bean beside the name)
    pg.click('#meBtn')
    pg.wait_for_timeout(900)
    shot(pg, dev, 5, NAMES[4])
    pg.click('#ovX')
    pg.wait_for_timeout(400)

    pg.evaluate("window.HL_TEST_FILL_MS=250")
    pg.click('[data-mode="m"]')
    pg.click('#playBtn')
    pg.wait_for_selector('#lockBtn', timeout=30000)
    wait_for(pg, 'G.players.length>1', 20000)      # the picker opens before the opponent has joined
    pg.evaluate("(()=>{const o=G.players.find(p=>p.pid!==PID);o.name=%r;o.el=%d;o.k=5;publishG()})()" % (OPP, MY_ELO + 31))
    pg.evaluate("ui.sec='%d';render(true)" % MY_SECRET)
    pg.wait_for_timeout(600)
    shot(pg, dev, 8, NAMES[7])                     # picking a secret number
    pg.click('#lockBtn')
    wait_for(pg, "G.phase==='play'&&G.stage==='await'", 40000)
    pg.wait_for_timeout(300)
    if not wait_for(pg, "!!document.querySelector('[data-pickdir]')", 60000):
        raise SystemExit('no HIGHER/LOWER screen reached')
    pg.evaluate("closeOv()")
    pg.wait_for_timeout(500)

    def ask(fracs, pick='h'):
        pg.click('[data-pickdir="%s"]' % pick)
        pg.wait_for_timeout(700)
        box = pg.eval_on_selector('#sldTrack', 'e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height]}')
        y = box[1] + box[3] / 2
        pg.mouse.move(box[0] + box[2] * fracs[0], y)
        pg.mouse.down()
        for f in fracs[1:]:
            pg.mouse.move(box[0] + box[2] * f, y)
            pg.wait_for_timeout(40)

    # first question: a clear YES that cuts the range
    ask([.5, .4, .34])
    pg.mouse.up()
    pg.evaluate("(()=>{const o=G.players.find(p=>p.pid!==PID);botSecrets[o.pid]=%d})()" % SECRET)
    pg.click('#askGo')
    wait_for(pg, "!!document.querySelector('.rb.live')", 5000, 30)
    pg.wait_for_timeout(2600)
    # second question: slider shown over the already narrowed range
    force_my_turn(pg)
    if not wait_for(pg, "!!document.querySelector('[data-pickdir]')", 8000):
        print(pg.evaluate("JSON.stringify({t:G.turn,st:G.stage,q:G.q,sub:G.sub,step:ui.step,tg:ui.target})"))
    pg.wait_for_timeout(600)
    ask([.5, .58, .64, .6])
    pg.mouse.up()
    pg.wait_for_timeout(600)
    shot(pg, dev, 2, NAMES[1])

    # pedestal guess view: opponent's number known to a 10 wide range, a few crossed out
    pg.evaluate("""(()=>{const o=G.players.find(p=>p.pid!==PID),s=botSecrets[o.pid],lo=Math.max(1,Math.min(s-4,9991));
      G.kn[PID][o.pid]={lo:lo,hi:lo+9,x:[lo+1,lo+3,lo+5,lo+8]};G.turn=G.players.findIndex(p=>p.pid===PID);
      G.sub=[o.pid];G.stage='await';G.q=null;G.seq++;publishG()})()""")
    wait_for(pg, "!!document.querySelector('.guessv')", 8000)
    pg.wait_for_timeout(1000)
    shot(pg, dev, 3, NAMES[2])

    # knockout: you guess the opponent's number, played by the game's own scene code, stopped at an exact moment
    pg.evaluate("""(()=>{const o=G.players.find(p=>p.pid!==PID);
      showScene(%r,o,NAME+' guessed '+fmt(%d)+'!',o.name+' '+CAPTION[%r],60000,byPid(PID),%d)})()""" % (DEATH, SECRET, DEATH, SECRET))
    pg.wait_for_timeout(200)
    pg.evaluate("t=>document.querySelector('#ov .stage').getAnimations({subtree:true}).forEach(a=>{a.pause();a.currentTime=t})", DEATH_MS)
    pg.wait_for_timeout(100)
    shot(pg, dev, 1, NAMES[0])
    pg.evaluate("closeOv()")

    # win sheet: rating count-up and the rank-up moment (Guesser -> Sharp)
    pg.evaluate("""(()=>{const g=G.gid;G.phase='over';G.win=PID;G.stage='show';G.q=null;
      eloLast={gid:g,d:27,from:%d,to:%d,up:true};showWinner()})()""" % (MY_ELO, MY_ELO + 27))
    if WIN_DEBUG:
        for t in range(8):
            pg.wait_for_timeout(500)
            pg.screenshot(path='/tmp/claude-0/win%d.png' % t)
    pg.wait_for_timeout(WIN_MS)
    shot(pg, dev, 4, NAMES[3])
    pg.click('#ovX')
    pg.wait_for_timeout(300)

    # play with friends lobby: four friends who joined with the code
    pg.evaluate("""(async()=>{await leaveGame();startSolo(false);G.max=10000;
      G.players=[{pid:PID,name:NAME,c:0,k:6,a:1,d:'',dg:0}];
      for(const [name,c,k] of [['Theo',1,5],['Ana',3,1],['Leo',4,7],['Zoe',2,2]]){
        const pid='p-'+name;G.players.push({pid,name,c,k,a:1,d:'',dg:0});
        peerMap.set(pid,{pres:{pid,name,role:'player',look:{c,k}},updatedAt:Date.now()})}
      mode='online';code='KMRT';render(true)})()""")
    pg.wait_for_timeout(1500)
    shot(pg, dev, 7, NAMES[6])
    if errs:
        print('  page errors:', errs[:3])
    ctx.close()


FEATURE_CSS = (
    '.panel,.info-btn,.mute-btn,.wins-pill,.elo-pill,.skygap,.hscene .fnum,.hscene .bird,.hs-walk,.hs-run,.hs-chase,.hs-catch,.hs-nap,.hs-kiter,.hs-b,.hs-ballx,.bfly,.hscene .cloud,.hscene .tree,.hscene .flower,.kite,#kiteSvg{display:none!important}'
    'main.home{max-width:none!important;width:1024px!important;margin:0!important;padding:0!important;min-height:500px!important;height:500px!important;overflow:hidden!important}'
    '.hscene{width:1024px!important}'
    '.hero{position:fixed!important;left:48px!important;right:auto!important;width:470px!important;top:150px;padding:0!important;z-index:5;display:block!important}'
    '.logo.big{font-size:92px!important;-webkit-text-stroke:10px #1E2240!important;width:100%!important;max-width:none!important;white-space:nowrap;text-align:left;text-wrap:nowrap!important}'
    '.hsun{left:-30px!important;top:-40px!important;transform:none!important}'
    '#fgBeans{position:absolute;right:60px;bottom:62px;width:430px;height:240px;z-index:6}'
    '#fgBeans span{position:absolute;width:190px;display:block}#fgBeans svg{width:100%;height:auto;display:block}'
    '#fgBeans .l{left:0;bottom:0}#fgBeans .r{right:0;bottom:10px;transform:scaleX(-1)}')


def feature_graphic(b):
    """Google Play feature graphic 1024x500: logo left, two beans mid-duel right, the real home hills, no other text."""
    print('feature graphic')
    ctx, pg, errs = new_page(b, 1024, 500, 1)
    PAGE[0] = page_html().replace('</style></head>', FEATURE_CSS + '</style></head>', 1).encode()
    pg.goto(APP_URL)
    pg.wait_for_timeout(1200)
    pg.evaluate("""(()=>{const m=document.querySelector('main.home');const d=document.createElement('div');d.id='fgBeans';
      d.innerHTML='<span class="l bob" style="'+ph(2.4,0)+'">'+charSVG({color:COLORS[0],acc:6,id:0},'happy')+'</span><span class="r bob" style="'+ph(2.4,.9)+'">'+charSVG({color:COLORS[1],acc:5,id:1},'scared')+'</span>';m.appendChild(d)})()""")
    pg.wait_for_timeout(1500)
    d = OUT / 'feature'
    d.mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(d / 'feature_graphic_1024x500.png'))
    print('  saved store/shots/feature/feature_graphic_1024x500.png', errs[:2])
    ctx.close()


HILLS = ('<svg viewBox="0 0 1320 420" width="1320" height="420" style="position:absolute;left:0;bottom:0">'
         '<path d="M-20 440V150H0C180 40 380 30 600 140S1000 230 1320 90H1340V440Z" fill="#7AD3A6" stroke="#1E2240" stroke-width="14"/>'
         '<path d="M-20 440V250H0C220 150 420 160 640 250S1060 300 1320 200H1340V440Z" fill="#3FB67A" stroke="#1E2240" stroke-width="14"/></svg>')


OG_CSS = (FEATURE_CSS.replace('1024px', '1200px').replace('500px', '630px')
          + 'html{zoom:1!important}'                 # the game shrinks wide, low windows
          'main.home .hero{left:0!important;width:1200px!important;top:52px}'
          '.logo.big{font-size:168px!important;-webkit-text-stroke:18px #1E2240!important;text-align:center!important}'
          '#ogLine{position:absolute;left:0;width:1200px;top:262px;z-index:6;text-align:center;white-space:nowrap;'
          'font-family:"Bagel Fat One";font-size:78px;line-height:1;color:#1E2240}'
          '#ogBeans{position:absolute;left:60px;right:60px;bottom:30px;z-index:6;display:flex;justify-content:space-between}'
          '#ogBeans span{width:140px}#ogBeans svg{width:100%;height:auto;display:block}')


def og_image(b):
    """og.png, 1200x630: the logo, the tagline on its own line below it, and the six beans on the real home hills."""
    print('link preview')
    ctx, pg, errs = new_page(b, 1200, 630, 1)
    PAGE[0] = page_html().replace('</style></head>', OG_CSS + '</style></head>', 1).encode()
    pg.goto(APP_URL)
    pg.wait_for_timeout(1200)
    pg.evaluate("""(()=>{const m=document.querySelector('main.home'),moods=['happy','idle','scared','happy','idle','happy'];
      m.insertAdjacentHTML('beforeend','<div id="ogLine">Hide a number. Guess theirs.</div><div id="ogBeans">'
        +COLORS.map((c,i)=>'<span>'+charSVG({color:c,acc:i,id:i},moods[i])+'</span>').join('')+'</div>')})()""")
    pg.wait_for_timeout(600)
    pg.screenshot(path=str(SITE_ROOT / 'og.png'))
    print('  saved og.png', errs[:2])
    ctx.close()


def frame(pg, src, out, caption, w, h, shot_w, shot_top):
    """One captioned picture: the real screenshot (rounded, ink outline) on the game's sky with hills, plus a short Bagel Fat One caption."""
    k = w / 1320                                   # drawn at 6.9" iPhone size, scaled for the others
    sw, sh = png_size(src)
    shot_h = round(shot_w * sh / sw)
    html = ('<!doctype html><style>' + font_css() +
            f'html,body{{margin:0;width:{w}px;height:{h}px;background:#7FD0E4;overflow:hidden;position:relative}}'
            f'.c{{font-family:"Bagel Fat One";font-size:{116*k:.1f}px;line-height:1;text-align:center;position:absolute;left:0;right:0;top:0;height:{shot_top}px;'
            f'display:grid;place-items:center;color:#fff;-webkit-text-stroke:{20*k:.1f}px #1E2240;paint-order:stroke fill;white-space:nowrap}}'
            f'.s{{position:absolute;left:{(w-shot_w)/2-14*k:.1f}px;top:{shot_top}px;width:{shot_w}px;height:{shot_h}px;border:{14*k:.1f}px solid #1E2240;border-radius:{96*k:.1f}px;overflow:hidden;box-sizing:content-box;background:#1E2240}}'
            f'.s img{{display:block;width:{shot_w}px;height:{shot_h}px}}</style>'
            f'<div class=c><span id=t>{caption}</span></div>{HILLS.replace('width="1320" height="420"', f'width="{w}" height="{420*k:.0f}"')}'
            f'<div class=s><img src="data:image/png;base64,{b64(src)}"></div>')
    pg.set_viewport_size({'width': w, 'height': h})
    pg.set_content(html)
    pg.wait_for_timeout(300)
    tw = pg.evaluate("document.getElementById('t').offsetWidth")
    if tw > w - 100 * k:
        raise SystemExit(f'caption too wide: {caption} {tw}')
    out.parent.mkdir(parents=True, exist_ok=True)
    pg.screenshot(path=str(out))
    print('  saved', out.relative_to(ROOT))


def framed(b):
    print('framed')
    ctx = b.new_context(viewport={'width': 1320, 'height': 2868}, device_scale_factor=1)
    pg = ctx.new_page()
    raw = lambda dev, name: OUT / dev / f'{NAMES.index(name) + 1}_{name}.png'
    for i, (name, label) in enumerate(STORE, 1):
        frame(pg, raw('iphone69', name), ENGLISH / 'iphone69' / f'{i}_{label}.png', CAPTIONS[name], 1320, 2868, 980, 380)
        # 1080x1920 is 9:16, the phone shape Google asks games for
        frame(pg, raw('android', name), ENGLISH / 'android' / f'{i}_{label}.png', CAPTIONS[name], 1080, 1920, 740, 236)
    for i, name in enumerate(NAMES[:7], 1):
        frame(pg, raw('iphone69', name), OUT / 'framed' / f'{i}_{name}.png', CAPTIONS[name], 1320, 2868, 980, 380)
    ctx.close()


def png_size(p):
    from PIL import Image
    with Image.open(p) as im:
        return im.size


def strip_alpha():
    """Both stores reject PNGs with an alpha channel: flatten every output to RGB."""
    from PIL import Image
    for f in [*OUT.rglob('*.png'), *ENGLISH.rglob('*.png'), SITE_ROOT / 'og.png']:
        im = Image.open(f)
        if im.mode != 'RGB':
            im.convert('RGB').save(f, optimize=True)


CUT_MS = 150
DEATH = 'piano'      # at 2.3 s the winner stands on the piano, clear of the BWANG!, and the loser is flat under it
DEATH_MS = 2300
WIN_MS = 3400
WIN_DEBUG = False


def main():
    global DEATH, DEATH_MS, CUT_MS
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='iphone69,android')
    ap.add_argument('--death', default=DEATH)
    ap.add_argument('--death-ms', type=int, default=DEATH_MS)
    ap.add_argument('--cut-ms', type=int, default=CUT_MS)
    ap.add_argument('--no-marketing', action='store_true')
    a = ap.parse_args()
    DEATH, DEATH_MS, CUT_MS = a.death, a.death_ms, a.cut_ms
    only = [s for s in a.only.split(',') if s]
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        try:
            for dev, (w, h, dsf) in DEVICES.items():
                if only and dev not in only:
                    continue
                run_device(b, dev, w, h, dsf)
            if not a.no_marketing:
                feature_graphic(b)
                og_image(b)
                framed(b)
        finally:
            b.close()
    strip_alpha()


if __name__ == '__main__':
    main()
