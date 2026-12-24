import { randomSessionCode, sessionServiceUuid } from './constants';

describe('BLE sessionServiceUuid & randomSessionCode', () => {
  it('generates 4-char hex session codes starting with "a" (0xA000 - 0xAFFF)', () => {
    for (let i = 0; i < 50; i++) {
      const code = randomSessionCode();
      expect(code).toMatch(/^a[0-9a-f]{3}$/);
    }
  });

  it('encodes a 4-char session code into 128-bit Bluetooth Base Service UUID', () => {
    expect(sessionServiceUuid('a3f2')).toBe('0000a3f2-0000-1000-8000-00805f9b34fb');
  });

  it('normalizes uppercase and strips non-hex characters safely', () => {
    expect(sessionServiceUuid('A3-F2!')).toBe('0000a3f2-0000-1000-8000-00805f9b34fb');
  });

  it('left-pads short codes with zeros', () => {
    expect(sessionServiceUuid('a1')).toBe('000000a1-0000-1000-8000-00805f9b34fb');
  });
});
