/** Short synthesized cues, with no asset transfers. */
export class Cues {
  private audio?: AudioContext;

  unlock(): void {
    if (typeof AudioContext === "undefined") return;
    try {
      this.audio ??= new AudioContext();
      this.suspend(false);
    } catch {
      // Gameplay is independent of audio support or autoplay policies.
    }
  }

  suspend(hidden: boolean): void {
    const audio = this.audio;
    if (!audio || audio.state === "closed") return;
    void (hidden ? audio.suspend() : audio.resume()).catch(() => {});
  }

  play(notes: readonly number[]): void {
    const audio = this.audio;
    if (!audio || audio.state !== "running") return;
    for (let index = 0; index < notes.length; index++) {
      const start = audio.currentTime + index * 0.07;
      const voice = audio.createOscillator();
      const volume = audio.createGain();
      voice.type = "sine";
      voice.frequency.value = notes[index];
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(0.07, start + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      voice.connect(volume).connect(audio.destination);
      voice.start(start);
      voice.stop(start + 0.19);
    }
  }

  close(): void {
    if (this.audio) void this.audio.close().catch(() => {});
    this.audio = undefined;
  }
}
