const growthNames = new Set(["stand-rise", "draw-stem", "unroll-leaf", "open-calyx"]);

export class FlowerInvitation {
  constructor(dialog, available, onChange) {
    this.dialog = dialog;
    this.storageKey = null;
    this.shownKeys = new Set();
    this.available = available;
    this.onChange = onChange;
    this.generation = 0;
    this.seen = false;
    dialog.addEventListener("close", onChange);
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("storage", event => {
      if (this.storageKey && event.key === this.storageKey && event.newValue === "shown" && !this.seen) {
        this.shownKeys.add(event.key);
        this.seen = true;
        onChange();
      }
    });
  }
  enterPlace(placeId) {
    this.leave();
    this.storageKey = "memory-flow-garden-invitation-v2:" + placeId;
    this.seen = this.wasShownHere();
  }
  wasShownHere() {
    if (!this.storageKey) return false;
    if (this.shownKeys.has(this.storageKey)) return true;
    try { return localStorage.getItem(this.storageKey) === "shown"; }
    catch { return false; }
  }
  dismiss() {
    if (this.dialog.open) this.dialog.close();
  }
  leave({restartVisit = false} = {}) {
    this.generation++;
    this.pending = false;
    if (this.storageKey || restartVisit) this.seen = false;
    this.storageKey = null;
    this.dismiss();
  }
  consider(field) {
    if (this.seen || this.pending || !this.available()) return;
    const generation = this.generation;
    this.pending = true;
    const wait = async () => {
      if (generation !== this.generation) return;
      if (!this.available()) { this.pending = false; return; }
      // A resize can replace growing stems. Check their replacements on the
      // next frame after cancellation; infinite breathing must never hold the card.
      const animations = field ? field.getAnimations({subtree:true}).filter(animation =>
        growthNames.has(animation.animationName) && animation.playState !== "finished") : [];
      if (animations.length) {
        await Promise.allSettled(animations.map(animation => animation.finished));
        if (generation === this.generation) requestAnimationFrame(wait);
        return;
      }
      this.pending = false;
      if (this.seen) return;
      if (this.wasShownHere()) {
        this.seen = true;
        this.onChange();
        return;
      }
      this.dialog.showModal();
      this.seen = true;
      if (this.storageKey) {
        this.shownKeys.add(this.storageKey);
        try { localStorage.setItem(this.storageKey, "shown"); } catch { /* Remember in this tab. */ }
      }
      this.onChange();
    };
    requestAnimationFrame(wait);
  }
}
