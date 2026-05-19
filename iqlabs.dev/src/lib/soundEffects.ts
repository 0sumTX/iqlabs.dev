// Sound Effects Utility for Hacker Theme
// Generates retro computer sounds using Web Audio API

/**
 * Creates a Web Audio API context (singleton)
 */
let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
  }
  return audioContext;
}

/**
 * Plays a short beep sound (terminal style)
 * @param frequency - Frequency in Hz (default: 800)
 * @param duration - Duration in seconds (default: 0.05)
 * @param volume - Volume 0-1 (default: 0.1)
 */
export function playBeep(frequency = 800, duration = 0.05, volume = 0.1) {
  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.frequency.value = frequency;
    oscillator.type = 'square'; // Square wave for retro sound

    gainNode.gain.setValueAtTime(volume, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration);
  } catch (error) {
    console.warn('Audio playback failed:', error);
  }
}


/**
 * Plays a hover sound (disabled - no sound)
 */
export function playHoverSound() {
  // No sound on hover
}

/**
 * Plays a click sound using MP3 file
 */
export function playClickSound() {
  try {
    const clickAudio = new Audio('/assets/click.mp3');
    clickAudio.volume = 0.3;
    clickAudio.play().catch((error) => {
      console.warn('Click sound playback failed:', error);
    });
  } catch (error) {
    console.warn('Click sound initialization failed:', error);
  }
}
export function playZoKoreanSound() {
  try {
    const clickAudio = new Audio('/assets/redefine.mp3');
    clickAudio.volume = 0.3;
    clickAudio.play().catch((error) => {
      console.warn('Click sound playback failed:', error);
    });
  } catch (error) {
    console.warn('Click sound initialization failed:', error);
  }
}
/**
 * Plays a success sound (ascending notes)
 */
export function playSuccessSound() {
  setTimeout(() => playBeep(800, 0.06, 0.1), 0);
  setTimeout(() => playBeep(1000, 0.06, 0.1), 60);
  setTimeout(() => playBeep(1200, 0.08, 0.12), 120);
}

/**
 * Plays an error sound (descending notes)
 */
export function playErrorSound() {
  setTimeout(() => playBeep(600, 0.08, 0.15), 0);
  setTimeout(() => playBeep(400, 0.12, 0.15), 80);
}

/**
 * Plays a typing sound (very short, quiet beep)
 */
export function playTypeSound() {
  playBeep(1000, 0.02, 0.05);
}

/**
 * Plays a notification sound (two-tone)
 */
export function playNotificationSound() {
  setTimeout(() => playBeep(1000, 0.08, 0.1), 0);
  setTimeout(() => playBeep(800, 0.08, 0.1), 100);
}

/**
 * Plays a power-up sound (rising frequency)
 */
export function playPowerUpSound() {
  const ctx = getAudioContext();
  try {
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(200, ctx.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(1200, ctx.currentTime + 0.3);

    gainNode.gain.setValueAtTime(0.15, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.3);
  } catch (error) {
    console.warn('Audio playback failed:', error);
  }
}

/**
 * Plays a glitch sound (random frequency shifts)
 */
export function playGlitchSound() {
  const frequencies = [800, 600, 1000, 700, 900];
  frequencies.forEach((freq, index) => {
    setTimeout(() => playBeep(freq, 0.02, 0.06), index * 15);
  });
}

/**
 * Creates a custom sound with specific parameters
 * @param options - Sound configuration
 */
export interface SoundOptions {
  frequency?: number;
  duration?: number;
  volume?: number;
  waveType?: OscillatorType;
  fadeOut?: boolean;
}

export function playCustomSound(options: SoundOptions = {}) {
  const {
    frequency = 800,
    duration = 0.1,
    volume = 0.1,
    waveType = 'sine',
    fadeOut = true,
  } = options;

  try {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.frequency.value = frequency;
    oscillator.type = waveType;

    if (fadeOut) {
      gainNode.gain.setValueAtTime(volume, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
    } else {
      gainNode.gain.value = volume;
    }

    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + duration);
  } catch (error) {
    console.warn('Audio playback failed:', error);
  }
}

/**
 * Plays a menu navigation sound (disabled - no sound)
 */
export function playMenuNavigateSound() {
  // No sound on menu navigation
}

/**
 * Plays a button press sound using MP3 file
 */
export function playButtonPressSound() {
  try {
    const buttonAudio = new Audio('/assets/click.mp3');
    buttonAudio.volume = 0.3;
    buttonAudio.play().catch((error) => {
      console.warn('Button press sound playback failed:', error);
    });
  } catch (error) {
    console.warn('Button press sound initialization failed:', error);
  }
}

/**
 * Plays a confirmation sound (positive feedback)
 */
export function playConfirmSound() {
  setTimeout(() => playBeep(1200, 0.05, 0.1), 0);
  setTimeout(() => playBeep(1400, 0.06, 0.12), 50);
}

/**
 * Initialize audio context on user interaction (required by browsers)
 */
export function initAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
  } catch (error) {
    console.warn('Could not initialize audio:', error);
  }
}

// Export all sound effects as a collection
export const sounds = {
  hover: playHoverSound,
  click: playClickSound,
  success: playSuccessSound,
  error: playErrorSound,
  type: playTypeSound,
  notification: playNotificationSound,
  powerUp: playPowerUpSound,
  glitch: playGlitchSound,
  menuNavigate: playMenuNavigateSound,
  buttonPress: playButtonPressSound,
  confirm: playConfirmSound,
  beep: playBeep,
  custom: playCustomSound,
  init: initAudio,
};

export default sounds;
