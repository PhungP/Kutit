// "Loa TV": plays on the TV's own speakers with an HTML5 <audio> element, driven by the background service (core/localdriver.js does the protocol). The driver runs only while the
// TV speaker is the selected speaker; leaving it silences the element at once. The app being hidden (Home) suspends this page, so playback stops until the user comes back, then the
// service's session sees the app return and resumes the track. Chromium 85 safe.
(function () {
  function install(c) {
    let drv = null, audio = null;
    const want = () => { const d = c.selected; return !!(d && d.kind === 'local'); };
    const silence = () => { if (!audio) return; try { audio.pause(); audio.removeAttribute('src'); audio.src = ''; audio.load(); } catch (e) {} };
    function refresh() {
      const w = want();
      if (w && !drv) {
        try { audio = audio || new Audio(); audio.preload = 'auto'; } catch (e) { return; }
        drv = self.G2P.localdriver.create({ audio, sync: r => c._localSync(r), pollMs: 300 });
        c.ensureService().then(() => { if (drv) drv.start(); }, () => {});
      } else if (!w && drv) { drv.stop(); drv = null; silence(); }
    }
    c.on(refresh); refresh();
    c.canPlayLocal = mime => !!(audio || (audio = new Audio())) && self.G2P.localdriver.canPlay(audio, mime);
  }
  (self.G2P = self.G2P || {}).localplayer = { install };
})();
