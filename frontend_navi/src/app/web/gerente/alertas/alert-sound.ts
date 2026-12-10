const key = 'naviport.alert-sound';
const toneHz = 740;
const silentGain = 0.0001;
const peakGain = 0.07;
const attackSeconds = 0.02;
const durationSeconds = 0.2;

/** Tono breve de alerta nueva; la preferencia de silencio se recuerda en este navegador. */
export class AlertSound {
  private context: AudioContext | null = null;

  enabled(): boolean {
    try { return localStorage.getItem(key) !== 'off'; } catch { return true; }
  }

  remember(enabled: boolean): void {
    try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch { /* Solo en memoria. */ }
  }

  /** Los navegadores bloquean el audio hasta que el usuario interactúa con la página; en ese caso no suena. */
  async play(): Promise<void> {
    if (typeof AudioContext === 'undefined') return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') await this.context.resume();
      const start = this.context.currentTime;
      const tone = this.context.createOscillator();
      const volume = this.context.createGain();
      tone.frequency.setValueAtTime(toneHz, start);
      volume.gain.setValueAtTime(silentGain, start);
      volume.gain.exponentialRampToValueAtTime(peakGain, start + attackSeconds);
      volume.gain.exponentialRampToValueAtTime(silentGain, start + durationSeconds);
      tone.connect(volume).connect(this.context.destination);
      tone.start(start);
      tone.stop(start + durationSeconds);
    } catch { /* El aviso visual ya informa de la alerta. */ }
  }

  dispose(): void {
    if (this.context && this.context.state !== 'closed') void this.context.close();
  }
}
