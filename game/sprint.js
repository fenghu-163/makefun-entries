// All times are 60 Hz ticks. The integral of the speed curve lets us schedule
// contacts in time, even as the rails accelerate under the cat.
const finish = 60 * 60;
const distance = t => t * (6 + 4.5 * t / finish);
const playerX = 218;

class RailSprint {
  constructor(random = Math.random) {
    this.time = this.score = this.streak = this.longest = this.perfects = 0;
    this.hearts = 3;
    this.rail = 1;
    this.lastFlip = this.lastHit = this.lastPerfect = -100;
    this.gates = [];
    let rail = 0, repeats = 1;
    for (let at = 116; at < finish - 8; at += Math.round(68 - 37 * at / finish)) {
      this.gates.push({ at, rail, distance: distance(at) });
      if (repeats < 2 && random() < 0.38) repeats++;
      else { rail ^= 1; repeats = 1; }
    }
    this.next = 0;
  }

  get finished() { return this.hearts === 0 || this.time >= finish; }
  get level() { return Math.min(4, 1 + Math.floor(this.time / 900)); }
  get multiplier() { return Math.min(8, 1 + Math.floor(this.streak / 4)); }
  get lane() {
    const u = Math.min(1, (this.time - this.lastFlip) / 10);
    return this.rail + (1 - 2 * this.rail) * (1 - u * u * (3 - 2 * u));
  }

  flipRails() {
    if (this.finished || this.time - this.lastFlip < 10) return false;
    this.rail ^= 1;
    this.lastFlip = this.time;
    return true;
  }

  tick() {
    if (this.finished) return;
    this.time++;
    const gate = this.gates[this.next];
    if (gate && this.time === gate.at) {
      this.next++;
      // The nose of the cat must cross the centre line before the mine.
      if ((this.time - this.lastFlip < 6 ? 1 - this.rail : this.rail) !== gate.rail) {
        this.hearts--;
        this.streak = 0;
        this.lastHit = this.time;
        return 'hit';
      }
      this.streak++;
      this.longest = Math.max(this.longest, this.streak);
      const perfect = this.time - this.lastFlip <= 14 && this.rail === gate.rail;
      this.score += (perfect ? 250 : 100) * this.multiplier;
      if (perfect) {
        this.perfects++;
        this.lastPerfect = this.time;
      }
      return perfect ? 'perfect' : 'bolt';
    }
  }
}
