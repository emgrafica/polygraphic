export function connectLive(deck, { session, host = false }) {
  const status = document.createElement("div");
  status.className = "live-status";
  status.setAttribute("role", "status");
  document.body.append(status);
  let stopped = false,
    active = false,
    timer,
    queued = false,
    last = "";
  const show = (text) => {
    status.replaceChildren(document.createTextNode(text));
  };
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
  };
  if (host) {
    const stopButton = () => {
      const b = document.createElement("button");
      b.textContent = "Stop session";
      b.onclick = async () => {
        try {
          const r = await fetch("/api/live/" + session, { method: "DELETE" });
          if (!r.ok) throw Error();
          stop();
          show("Audience session ended.");
        } catch {
          show("Could not stop the session. Try again.");
          stopButton();
        }
      };
      status.append(b);
    };
    const push = async () => {
      if (stopped) return;
      if (active) {
        queued = true;
        return;
      }
      active = true;
      const state = deck.getState();
      try {
        const r = await fetch("/api/live/" + session, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            indexh: state.indexh,
            indexv: state.indexv,
            indexf: Number.isInteger(state.indexf) ? state.indexf : -1,
          }),
        });
        if (!r.ok) throw Error();
        show("Presenting live · audience connected by link");
        stopButton();
      } catch {
        show("Audience sync disconnected. Check your connection.");
        stopButton();
      } finally {
        active = false;
        if (queued) {
          queued = false;
          push();
        }
      }
    };
    deck.on("slidechanged", push);
    deck.on("fragmentshown", push);
    deck.on("fragmenthidden", push);
    push();
  } else {
    deck.configure({
      controls: false,
      keyboard: false,
      touch: false,
      overview: false,
      autoSlide: 0,
      loop: false,
    });
    const poll = async () => {
      if (stopped) return;
      try {
        const r = await fetch("/api/live/" + session + "?state=1");
        if (r.status === 404) {
          stop();
          show("This audience session has ended.");
          return;
        }
        if (!r.ok) throw Error();
        const data = await r.json(),
          key = JSON.stringify(data.state);
        if (last !== key) {
          deck.slide(data.state.indexh, data.state.indexv, data.state.indexf);
          last = key;
        }
        show("Live · following the presenter");
      } catch {
        show("Reconnecting to the presenter…");
      }
      timer = setTimeout(poll, 1500);
    };
    poll();
  }
  addEventListener("pagehide", stop, { once: true });
}
