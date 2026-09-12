import { describe, expect, it } from 'vitest';
import { SAMPLE_RATE, arpeggio, bikeBell, blip, busDoor, crowdMurmur, dogBark, planeRumble, busHorn, busRide, carPass, motoPass, ringtone, subteRide, cityAmbience, encodeWav, footstep, horn, hornDouble, rain, shutter, trafficRumble, waves, crickets, wavDataUri } from './synth';

const peak = (samples: Float32Array) => samples.reduce((max, s) => Math.max(max, Math.abs(s)), 0);

describe('síntesis de sonidos', () => {
  it.each([
    ['paso', footstep(0)],
    ['blip', blip(440, 880)],
    ['arpegio', arpeggio(523, [0, 4, 7, 12])],
    ['bocina', horn()],
    ['bocina doble', hornDouble()],
    ['timbre', ringtone()],
    ['moto que pasa', motoPass()],
    ['timbre de bici', bikeBell()],
    ['ladrido', dogBark(1)],
    ['puerta del colectivo', busDoor()],
    ['avión', planeRumble(2)],
    ['murmullo', crowdMurmur(2)],
    ['colectivo que arranca', busRide()],
    ['subte', subteRide()],
    ['bocina de colectivo', busHorn()],
    ['auto que pasa', carPass(1)],
    ['colectivo que pasa', carPass(0, true)],
    ['ambiente', cityAmbience(2)],
    ['lluvia', rain(2)],
    ['obturador', shutter()],
    ['tránsito', trafficRumble(2)],
    ['olas', waves(2)],
    ['grillos', crickets(2)],
  ])('%s tiene señal, sin NaN ni recorte', (_, samples) => {
    expect(samples.length).toBeGreaterThan(0);
    expect(samples.every((s) => Number.isFinite(s))).toBe(true);
    expect(peak(samples)).toBeGreaterThan(0.05);
    expect(peak(samples)).toBeLessThanOrEqual(1);
  });

  it('es determinista', () => {
    expect(footstep(1)).toEqual(footstep(1));
    expect(footstep(1)).not.toEqual(footstep(2));
  });

  it('el ambiente cierra el loop sin salto', () => {
    const loop = cityAmbience(4);
    const last = loop[loop.length - 1] ?? 0;
    const first = loop[0] ?? 0;
    expect(Math.abs(last - first)).toBeLessThan(0.05);
  });

  it('arma un WAV PCM mono de 16 bits válido', () => {
    const samples = new Float32Array([0, 1, -1, 0.5]);
    const bytes = encodeWav(samples);
    const view = new DataView(bytes.buffer);
    expect(String.fromCharCode(...bytes.subarray(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...bytes.subarray(8, 12))).toBe('WAVE');
    expect(view.getUint32(24, true)).toBe(SAMPLE_RATE);
    expect(view.getUint32(40, true)).toBe(8);
    expect(view.getInt16(46, true)).toBe(0x7fff);
    expect(view.getInt16(48, true)).toBe(-0x8000);
    expect(wavDataUri(samples).startsWith('data:audio/wav;base64,UklGR')).toBe(true);
  });
});
