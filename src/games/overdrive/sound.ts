// Keep the audio context tied to a user-initiated race, including restarts.
export function ignition() {
  if (!window.AudioContext) return;
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.connect(master);
  const engines = [1, 1.013, 2].map((ratio) => {
    const voice = ctx.createOscillator();
    voice.type = 'sawtooth';
    voice.connect(filter);
    voice.start();
    return { voice, ratio };
  });
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource(),
    hiss = ctx.createGain();
  const band = ctx.createBiquadFilter();
  source.buffer = noise;
  source.loop = true;
  band.type = 'bandpass';
  source.connect(band).connect(hiss).connect(master);
  source.start();
  let count = -4;
  return {
    play(speed: number, time: number, skid: boolean, boost: boolean, muted: boolean) {
      const now = ctx.currentTime;
      master.gain.setTargetAtTime(muted ? 0 : 0.048, now, 0.025);
      const rev = 36 + speed * 0.88 + (speed % 14) * 2.6;
      for (const { voice, ratio } of engines) voice.frequency.setTargetAtTime(rev * ratio, now, 0.07);
      filter.frequency.setTargetAtTime(125 + speed * 6, now, 0.08);
      band.frequency.setTargetAtTime(skid ? 1600 : boost ? 720 : 250, now, 0.08);
      hiss.gain.setTargetAtTime(skid ? 2.6 : boost ? 2.1 : speed / 135, now, 0.04);
      const beat = Math.floor(time);
      if (count !== beat && beat <= 0) {
        const tone = ctx.createOscillator(),
          env = ctx.createGain();
        tone.frequency.value = beat === 0 ? 985 : 554;
        env.gain.setValueAtTime(1, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + (beat === 0 ? 0.64 : 0.28));
        tone.connect(env).connect(master);
        tone.start();
        tone.stop(now + 0.7);
        count = beat;
      }
    },
    silence() {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    },
    close() {
      void ctx.close();
    },
  };
}
