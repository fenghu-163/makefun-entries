let run, paused = false, best = 0, audio, start;
const statusText = document.querySelector('output');
try { best = Number(localStorage.getItem('voltpaw.best')) || 0; } catch {}

function startOrFlip() {
  if (!cat.complete || !cat.naturalWidth) return;
  if (!audio && window.AudioContext) {
    try { audio = new AudioContext(); } catch {}
  }
  if (paused) {
    start = performance.now() - run.time*1000/60;
    paused = false;
  } else if (!run || run.finished) {
    run = new RailSprint();
    start = performance.now();
    statusText.value = 'Go! Press Space to flip. Take the yellow bolts.';
    sound('flip');
  } else if (run.flipRails()) sound('flip');
}

function sound(event) {
  if (!audio || audio.state === 'closed') return;
  const [from, to, duration] = {
    flip: [160, 670, .085], hit: [190, 34, .29],
    bolt: [860, 1350, .073], perfect: [590, 2360, .15],
  }[event];
  const t = audio.currentTime, source = audio.createOscillator(), volume = audio.createGain();
  source.type = event === 'hit' ? 'sawtooth' : 'sine';
  source.frequency.setValueAtTime(from, t);
  source.frequency.exponentialRampToValueAtTime(to, t+duration);
  volume.gain.setValueAtTime(.001, t);
  volume.gain.linearRampToValueAtTime(.08, t+.006);
  volume.gain.exponentialRampToValueAtTime(.001, t+duration);
  source.connect(volume).connect(audio.destination);
  source.start(t);
  source.stop(t+duration);
}

function frame(stamp) {
  const now = stamp/1000;
  if (!run) titleScreen(now);
  else if (paused) {
    liveSprint(run);
    rect(0, 0, 1280, 800, '#060422cd');
    label('PAUSED', 640, 340, 99, 'white', 'center', true);
    promptBar(390, 441, 'RESUME');
  } else {
    const target = Math.floor((stamp - start)*60/1000);
    while (!run.finished && run.time < target) {
      const event = run.tick();
      if (event) sound(event);
      if (run.finished) {
        best = Math.max(best, run.score);
        try { localStorage.setItem('voltpaw.best', String(best)); } catch {}
        statusText.value = (run.hearts ? '60s CLEAR! ' : 'Game over. ')+'Score '+run.score+'. Press Space to retry.';
      }
    }
    if (run.finished) gameOver(run, best, now);
    else liveSprint(run);
  }
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', event => {
  if (event.code !== 'Space') return;
  event.preventDefault();
  if (!event.repeat) startOrFlip();
});
canvas.addEventListener('pointerdown', event => {
  if (event.isPrimary && event.button === 0) startOrFlip();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run && !run.finished) paused = true;
});
window.addEventListener('load', () => requestAnimationFrame(frame));
